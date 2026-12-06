import { AUTH_CONSTANTS } from '@ping/shared';

export interface ImageKitConfig {
  publicKey: string;
  privateKey: string;
  urlEndpoint: string;
  isConfigured: boolean;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  isConfigured: boolean;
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
  redisUrl: string;
  smtp: SmtpConfig;
  imagekit: ImageKitConfig;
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

export function loadImageKitConfig(
  env: Record<string, string | undefined> = process.env,
): ImageKitConfig {
  const nodeEnv = env['NODE_ENV'] ?? 'development';
  const publicKey = env['IMAGEKIT_PUBLIC_KEY']?.trim() ?? '';
  const privateKey = env['IMAGEKIT_PRIVATE_KEY']?.trim() ?? '';
  const rawEndpoint = env['IMAGEKIT_URL_ENDPOINT']?.trim() ?? '';

  if (rawEndpoint) {
    let parsed: URL;
    try {
      parsed = new URL(rawEndpoint);
    } catch {
      throw new Error('Invalid IMAGEKIT_URL_ENDPOINT: must be a valid http(s) URL');
    }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Invalid IMAGEKIT_URL_ENDPOINT: must use http:// or https://');
    }
  }

  const hasAny = Boolean(publicKey || privateKey || rawEndpoint);
  const hasAll = Boolean(publicKey && privateKey && rawEndpoint);

  if (nodeEnv === 'production' && !hasAll) {
    throw new Error(
      'Missing required ImageKit environment variables: IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, IMAGEKIT_URL_ENDPOINT',
    );
  }

  if (hasAny && !hasAll) {
    throw new Error(
      'Incomplete ImageKit configuration: IMAGEKIT_PUBLIC_KEY, IMAGEKIT_PRIVATE_KEY, and IMAGEKIT_URL_ENDPOINT must all be set together',
    );
  }

  return {
    publicKey,
    privateKey,
    urlEndpoint: rawEndpoint.replace(/\/+$/, ''),
    isConfigured: hasAll,
  };
}

export function loadSmtpConfig(env: Record<string, string | undefined> = process.env): SmtpConfig {
  const nodeEnv = env['NODE_ENV'] ?? 'development';
  const host = env['SMTP_HOST']?.trim() || 'smtp.gmail.com';
  const rawPort = env['SMTP_PORT']?.trim() || '587';
  const port = Number(rawPort);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid SMTP_PORT "${rawPort}": must be an integer between 1 and 65535`);
  }

  const rawSecure = env['SMTP_SECURE']?.trim().toLowerCase();
  const secure = rawSecure === 'true' ? true : rawSecure === 'false' || !rawSecure ? false : false;
  if (rawSecure && rawSecure !== 'true' && rawSecure !== 'false') {
    throw new Error(`Invalid SMTP_SECURE "${rawSecure}": must be "true" or "false"`);
  }

  const user = env['SMTP_USER']?.trim() ?? '';
  const pass = env['SMTP_PASS']?.trim() ?? '';
  const from = env['SMTP_FROM']?.trim() || (user ? `Ping <${user}>` : 'Ping <noreply@ping.app>');

  if ((user && !pass) || (!user && pass)) {
    throw new Error(
      'Incomplete SMTP configuration: both SMTP_USER and SMTP_PASS must be provided together',
    );
  }

  const isConfigured = Boolean(host && user && pass);
  if (nodeEnv === 'production' && !isConfigured) {
    throw new Error(
      'Missing required SMTP environment variables in production: SMTP_USER and SMTP_PASS',
    );
  }

  return {
    host,
    port,
    secure,
    user,
    pass,
    from,
    isConfigured,
  };
}

const PRIVATE_LAN_HOST_REGEX =
  /^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})$/i;

export function isOriginAllowed(origin: string | undefined, config: AppConfig): boolean {
  if (!origin) {
    return true;
  }
  if (config.allowedOrigins.includes(origin)) {
    return true;
  }
  if (config.nodeEnv === 'production') {
    return false;
  }

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return PRIVATE_LAN_HOST_REGEX.test(parsed.hostname);
  } catch {
    return false;
  }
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
    redisUrl: process.env['REDIS_URL']?.trim() ?? '',
    smtp: loadSmtpConfig(),
    imagekit: loadImageKitConfig(),
  };
}
