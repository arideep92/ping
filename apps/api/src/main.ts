import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AUTH_CONSTANTS, ApiErrorCode } from '@ping/shared';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { isOriginAllowed, loadAppConfig } from './config/env';

async function bootstrap(): Promise<void> {
  const initialEnv = process.env['NODE_ENV'] ?? 'development';
  const app = await NestFactory.create(AppModule, {
    logger:
      initialEnv === 'production' ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug'],
  });

  // Load config after NestFactory.create so ConfigModule has populated process.env from .env
  const config = loadAppConfig();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  // Defense-in-depth CSRF Origin check for cookie-authenticated state-changing requests
  const mutatingMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const hasSessionCookie = Boolean(
      (req.cookies as Record<string, unknown> | undefined)?.[AUTH_CONSTANTS.SESSION_COOKIE_NAME],
    );
    const origin = req.headers['origin'];
    if (
      mutatingMethods.has(req.method) &&
      hasSessionCookie &&
      typeof origin === 'string' &&
      !isOriginAllowed(origin, config)
    ) {
      res.status(403).json({
        success: false,
        error: {
          code: ApiErrorCode.FORBIDDEN,
          message: 'Cross-origin request blocked',
        },
        timestamp: new Date().toISOString(),
        path: req.url,
      });
      return;
    }
    next();
  });

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      callback(null, isOriginAllowed(origin, config));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Ping-Client'],
  });

  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen(config.port, '0.0.0.0');
  Logger.log(`Ping API listening on http://localhost:${config.port}`, 'Bootstrap');
}

void bootstrap();
