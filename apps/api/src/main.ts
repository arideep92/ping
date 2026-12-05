import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { loadAppConfig } from './config/env';

async function bootstrap(): Promise<void> {
  const initialEnv = process.env['NODE_ENV'] ?? 'development';
  const app = await NestFactory.create(AppModule, {
    logger:
      initialEnv === 'production' ? ['error', 'warn', 'log'] : ['error', 'warn', 'log', 'debug'],
  });

  // Load config after NestFactory.create so ConfigModule has populated process.env from .env
  const config = loadAppConfig();

  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: config.allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Ping-Client'],
  });

  app.useGlobalFilters(new AllExceptionsFilter());

  await app.listen(config.port);
  Logger.log(`Ping API listening on http://localhost:${config.port}`, 'Bootstrap');
}

void bootstrap();
