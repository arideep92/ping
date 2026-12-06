# Ping — Social Networking Platform (Authentication MVP)

Ping is a TypeScript monorepo for a modern dark-mode social networking platform across Web (Next.js + Tailwind CSS) and Android (React Native + Expo), backed by NestJS, Prisma, and PostgreSQL.

## Workspace Structure

```text
ping/
├── apps/
│   ├── api/          # NestJS REST API (Auth, OTP, Sessions, Argon2id, Gmail SMTP)
│   ├── web/          # Next.js 16 + Tailwind CSS v4 authentication UI
│   └── mobile/       # Expo + React Native Android authentication UI
├── packages/
│   ├── database/     # Prisma schema, migrations, and Prisma Client exports
│   ├── shared/       # Shared auth constants, E.164 phone normalization, DTO types
│   └── validation/   # Shared Zod validation schemas
└── infrastructure/
    └── docker/
```

## Prerequisites (Ubuntu Linux)

- Node.js 22+
- npm 9+
- Local PostgreSQL 18+

## 1. Install Dependencies

```bash
npm install
npm run build:packages
```

## 2. Configure PostgreSQL (Local)

Create a PostgreSQL role and database for local development:

```bash
sudo -u postgres psql -c "CREATE USER ping WITH PASSWORD 'ping_dev_password' CREATEDB;"
sudo -u postgres psql -c "CREATE DATABASE ping OWNER ping;"
```

## 3. Configure Environment Variables

Copy the example environment files and replace secrets before starting:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

Generate strong secrets for `SESSION_SECRET` and `OTP_SECRET`:

```bash
openssl rand -hex 32
```

> **Note on Email Delivery (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`)**:
> Configure `SMTP_HOST="smtp.gmail.com"`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS` (Gmail App Password), and `SMTP_FROM` in `.env` to send verification emails via Gmail SMTP. When SMTP credentials are empty in `NODE_ENV=development`, the API skips outbound email delivery without failing startup. OTPs, passwords, and SMTP secrets are never logged.

## 4. Run Database Migrations

```bash
npm run db:generate
npm run db:migrate
```

## 5. Start Services

In separate terminals:

```bash
# 1. Start NestJS API (http://localhost:4000)
npm run dev:api

# 2. Start Next.js Web App (http://localhost:3000)
npm run dev:web

# 3. Start Expo Android App
npm run dev:mobile
```

## 6. Run Tests & Checks

```bash
npm run typecheck
npm run test
```

## Authentication Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/auth/register` | Create account, normalize phone (unverified), hash password (Argon2id), send 6-digit OTP |
| `POST` | `/auth/send-otp` | Send/resend 6-digit email OTP with 60s cooldown and hourly rate limiting |
| `POST` | `/auth/verify-email` | Verify 6-digit single-use OTP (5-min expiry, max 5 attempts) and start session |
| `POST` | `/auth/login` | Sign in with verified email or username (cookie for web, Bearer token for mobile) |
| `POST` | `/auth/logout` | Revoke active session and clear session cookie |
| `GET` | `/auth/me` | Fetch authenticated user profile |
| `PATCH` | `/auth/profile` | Save display name and bio during profile setup |
| `POST` | `/auth/password-reset/request` | Account recovery foundation: send password reset OTP |
| `POST` | `/auth/password-reset/confirm` | Account recovery foundation: verify reset OTP, update password, revoke sessions |
