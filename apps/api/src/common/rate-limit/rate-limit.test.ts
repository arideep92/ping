import { Controller, Get, HttpStatus, UseGuards } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ApiErrorCode } from '@ping/shared';
import assert from 'node:assert/strict';
import test from 'node:test';
import 'reflect-metadata';
import request from 'supertest';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { RateLimit, RateLimitGuard } from './rate-limit.guard';
import { RateLimitModule } from './rate-limit.module';

@Controller('rl-test')
class RateLimitTestController {
  @Get('limited')
  @UseGuards(RateLimitGuard)
  @RateLimit({ keyPrefix: 'test:limited', limit: 2, windowSeconds: 60 })
  limited(): { ok: boolean } {
    return { ok: true };
  }
}

test('RateLimitGuard enforces request limit and returns 429 RATE_LIMITED with Retry-After', async () => {
  const moduleRef = await Test.createTestingModule({
    imports: [RateLimitModule],
    controllers: [RateLimitTestController],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  try {
    const server = app.getHttpServer();

    const r1 = await request(server).get('/rl-test/limited').expect(200);
    assert.equal(r1.headers['x-ratelimit-limit'], '2');
    assert.equal(r1.headers['x-ratelimit-remaining'], '1');

    const r2 = await request(server).get('/rl-test/limited').expect(200);
    assert.equal(r2.headers['x-ratelimit-remaining'], '0');

    const r3 = await request(server).get('/rl-test/limited').expect(HttpStatus.TOO_MANY_REQUESTS);
    assert.equal(r3.body.error.code, ApiErrorCode.RATE_LIMITED);
    assert.ok(Number(r3.headers['retry-after']) >= 1);
  } finally {
    await app.close();
  }
});

test('RateLimitGuard uses Redis when configured and fails open to in-memory on Redis error', async () => {
  const guard = new RateLimitGuard();
  let redisCalls = 0;
  let shouldFail = false;
  guard.setRedisClientForTesting({
    incrementWindow: async () => {
      redisCalls += 1;
      if (shouldFail) {
        throw new Error('ECONNREFUSED');
      }
      return { count: redisCalls, ttlMs: 30_000 };
    },
    close: async () => undefined,
  });

  const moduleRef = await Test.createTestingModule({
    imports: [RateLimitModule],
    controllers: [RateLimitTestController],
  })
    .overrideGuard(RateLimitGuard)
    .useValue(guard)
    .compile();

  const app = moduleRef.createNestApplication();
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();

  try {
    const server = app.getHttpServer();

    const r1 = await request(server).get('/rl-test/limited').expect(200);
    assert.equal(r1.headers['x-ratelimit-remaining'], '1');

    const r2 = await request(server).get('/rl-test/limited').expect(200);
    assert.equal(r2.headers['x-ratelimit-remaining'], '0');

    const r3 = await request(server).get('/rl-test/limited').expect(HttpStatus.TOO_MANY_REQUESTS);
    assert.equal(r3.body.error.code, ApiErrorCode.RATE_LIMITED);
    assert.equal(redisCalls, 3);

    // When Redis errors, guard falls back to in-memory limiter instead of crashing
    shouldFail = true;
    const fallbackRes = await request(server).get('/rl-test/limited').expect(200);
    assert.equal(fallbackRes.headers['x-ratelimit-remaining'], '1');
  } finally {
    await app.close();
  }
});
