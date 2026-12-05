import { AUTH_CONSTANTS } from '@ping/shared';

export type StorageProviderType = 's3' | 'r2';

export interface StorageConfig {
  provider: StorageProviderType;
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  webOrigin: string;
  allowedOrigins: string[];
  sessionSecret: string;
  otpSecret: string;
  sessionTtlDays: number;
  cookieSecure: boolean;
  resendApiKey: string | undefined;
  resendFromEmail: string;
  storage: StorageConfig;
}

function getRequiredSecret(envKey: string, devFallback: string, nodeEnv: string): string {
  const value = process.env[envKey]?.trim();
  if (value && value.length >= 16) {
    return value;
  }
  if (nodeEnv === 'production') {
    throw new Error(`Missing or insecure required environment variable: ${envKey}`);
  }
  return devFallback;
}

function getStorageVar(envKey: string, devFallback: string, nodeEnv: string): string {
  const value = process.env[envKey]?.trim();
  if (value) {
    return value;
  }
  if (nodeEnv === 'production') {
    throw new Error(`Missing required storage environment variable: ${envKey}`);
  }
  return devFallback;
}

export function loadStorageConfig(): StorageConfig {
  const nodeEnv = process.env['NODE_ENV'] ?? 'development';
  const r2AccountId = process.env['R2_ACCOUNT_ID']?.trim();
  const explicitProvider = process.env['STORAGE_PROVIDER']?.trim().toLowerCase();

  const provider: StorageProviderType =
    explicitProvider === 'r2' || (!explicitProvider && Boolean(r2AccountId)) ? 'r2' : 's3';

  const bucket = getStorageVar('STORAGE_BUCKET', 'ping-dev-media', nodeEnv);
  const region =
    process.env['STORAGE_REGION']?.trim() || (provider === 'r2' ? 'auto' : 'us-east-1');

  const explicitEndpoint = process.env['STORAGE_ENDPOINT']?.trim();
  const endpoint =
    explicitEndpoint ||
    (provider === 'r2' && r2AccountId
      ? `https://${r2AccountId}.r2.cloudflarestorage.com`
      : undefined);

  const accessKeyId = getStorageVar('STORAGE_ACCESS_KEY_ID', 'ping-dev-access-key', nodeEnv);
  const secretAccessKey = getStorageVar(
    'STORAGE_SECRET_ACCESS_KEY',
    'ping-dev-secret-key',
    nodeEnv,
  );
  const publicBaseUrl = getStorageVar(
    'STORAGE_PUBLIC_BASE_URL',
    'https://media.ping.local',
    nodeEnv,
  ).replace(/\/+$/, '');

  return {
    provider,
    bucket,
    region,
    endpoint,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
  };
}

export function loadAppConfig(): AppConfig {
  const nodeEnv = process.env['NODE_ENV'] ?? 'development';
  const port = Number(process.env['PORT'] ?? '4000');
  const webOrigin = process.env['WEB_ORIGIN'] ?? 'http://localhost:3000';
  const allowedOriginsRaw = process.env['ALLOWED_ORIGINS'] ?? webOrigin;
  const allowedOrigins = allowedOriginsRaw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  const sessionTtlDays = Number(
    process.env['SESSION_TTL_DAYS'] ?? String(AUTH_CONSTANTS.SESSION_TTL_DAYS),
  );
  const cookieSecure =
    process.env['COOKIE_SECURE'] === 'true' ||
    (nodeEnv === 'production' && process.env['COOKIE_SECURE'] !== 'false');

  return {
    nodeEnv,
    port: Number.isFinite(port) && port > 0 ? port : 4000,
    webOrigin,
    allowedOrigins,
    sessionSecret: getRequiredSecret(
      'SESSION_SECRET',
      'ping-dev-session-secret-change-in-production-001',
      nodeEnv,
    ),
    otpSecret: getRequiredSecret(
      'OTP_SECRET',
      'ping-dev-otp-secret-change-in-production-001',
      nodeEnv,
    ),
    sessionTtlDays: Number.isFinite(sessionTtlDays) && sessionTtlDays > 0 ? sessionTtlDays : 30,
    cookieSecure,
    resendApiKey: process.env['RESEND_API_KEY']?.trim() || undefined,
    resendFromEmail: process.env['RESEND_FROM_EMAIL']?.trim() || 'Ping <onboarding@resend.dev>',
    storage: loadStorageConfig(),
  };
}
