import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  Logger,
  OnModuleDestroy,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiErrorCode } from '@ping/shared';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../../auth/auth.types';
import { AppException } from '../errors/app-exception';
import { RespRedisRateLimitClient, type RedisRateLimitClientLike } from './redis-rate-limit.client';

export const RATE_LIMIT_KEY = 'ping:rate_limit';
const MAX_MEMORY_BUCKETS = 50_000;

export interface RateLimitOptions {
  limit: number;
  windowSeconds: number;
  keyPrefix: string;
}

export const RateLimit = (options: RateLimitOptions) => SetMetadata(RATE_LIMIT_KEY, options);

interface Bucket {
  count: number;
  resetAt: number;
}

@Injectable()
export class RateLimitGuard implements CanActivate, OnModuleDestroy {
  private readonly logger = new Logger(RateLimitGuard.name);
  private readonly buckets = new Map<string, Bucket>();
  private readonly reflector = new Reflector();
  private readonly cleanupTimer: NodeJS.Timeout;
  private redisClient: RedisRateLimitClientLike | null = null;

  constructor() {
    const redisUrl = process.env['REDIS_URL']?.trim();
    if (redisUrl) {
      try {
        this.redisClient = new RespRedisRateLimitClient(redisUrl);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Invalid REDIS_URL';
        this.logger.warn(`Disabling Redis rate limiting due to invalid REDIS_URL: ${msg}`);
      }
    }

    this.cleanupTimer = setInterval(() => this.pruneExpired(), 60_000);
    this.cleanupTimer.unref();
  }

  /**
   * Allows tests to inject a mocked Redis client without opening network sockets.
   */
  setRedisClientForTesting(client: RedisRateLimitClientLike | null): void {
    this.redisClient = client;
  }

  async onModuleDestroy(): Promise<void> {
    clearInterval(this.cleanupTimer);
    this.buckets.clear();
    if (this.redisClient) {
      await this.redisClient.close().catch(() => null);
    }
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<RateLimitOptions | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const actorKey = request.auth?.user.id
      ? `u:${request.auth.user.id}`
      : `ip:${request.ip || request.socket.remoteAddress || 'unknown'}`;
    const bucketKey = `${options.keyPrefix}:${actorKey}`;
    const windowMs = options.windowSeconds * 1000;

    if (this.redisClient) {
      let redisResult: { count: number; ttlMs: number } | null = null;
      try {
        redisResult = await this.redisClient.incrementWindow(bucketKey, windowMs);
      } catch (error) {
        const msg = error instanceof Error ? error.message : 'Unknown Redis error';
        this.logger.warn(`Redis rate limit failed (${msg}); falling back to in-memory limiter`);
      }
      if (redisResult) {
        return this.applyDecision(response, options.limit, redisResult.count, redisResult.ttlMs);
      }
    }

    const now = Date.now();
    let bucket = this.buckets.get(bucketKey);

    if (!bucket || bucket.resetAt <= now) {
      if (this.buckets.size >= MAX_MEMORY_BUCKETS) {
        this.pruneExpired();
        if (this.buckets.size >= MAX_MEMORY_BUCKETS) {
          const oldestKey = this.buckets.keys().next().value;
          if (oldestKey) this.buckets.delete(oldestKey);
        }
      }
      bucket = { count: 0, resetAt: now + windowMs };
      this.buckets.set(bucketKey, bucket);
    }

    bucket.count += 1;
    const ttlMs = Math.max(1, bucket.resetAt - now);
    return this.applyDecision(response, options.limit, bucket.count, ttlMs);
  }

  private applyDecision(response: Response, limit: number, count: number, ttlMs: number): boolean {
    const remaining = Math.max(0, limit - count);
    const retryAfterSeconds = Math.max(1, Math.ceil(ttlMs / 1000));

    response.setHeader('X-RateLimit-Limit', String(limit));
    response.setHeader('X-RateLimit-Remaining', String(remaining));

    if (count > limit) {
      throw new AppException({
        code: ApiErrorCode.RATE_LIMITED,
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: 'Too many requests. Please slow down and try again shortly.',
        retryAfterSeconds,
      });
    }

    return true;
  }

  private pruneExpired(): void {
    const now = Date.now();
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }
}
