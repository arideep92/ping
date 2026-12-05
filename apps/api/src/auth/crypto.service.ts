import { Injectable } from '@nestjs/common';
import { AUTH_CONSTANTS, type OtpPurpose } from '@ping/shared';
import * as argon2 from 'argon2';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { loadAppConfig } from '../config/env';

@Injectable()
export class CryptoService {
  private readonly config = loadAppConfig();
  // Precomputed Argon2id hash of an unused random string for constant-time login checks
  private dummyPasswordHashPromise: Promise<string> | null = null;

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verifyPassword(hash: string, password: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  async verifyDummyPassword(password: string): Promise<void> {
    if (!this.dummyPasswordHashPromise) {
      this.dummyPasswordHashPromise = this.hashPassword('ping-dummy-timing-guard-password');
    }
    const dummyHash = await this.dummyPasswordHashPromise;
    await this.verifyPassword(dummyHash, password);
  }

  generateOtpCode(): string {
    const max = 10 ** AUTH_CONSTANTS.OTP_LENGTH;
    return randomInt(0, max).toString().padStart(AUTH_CONSTANTS.OTP_LENGTH, '0');
  }

  hashOtp(email: string, purpose: OtpPurpose, otp: string): string {
    return createHmac('sha256', this.config.otpSecret)
      .update(`${purpose}:${email.toLowerCase()}:${otp}`)
      .digest('hex');
  }

  verifyOtpHash(email: string, purpose: OtpPurpose, otp: string, storedHash: string): boolean {
    const candidateHash = this.hashOtp(email, purpose, otp);
    const candidateBuf = Buffer.from(candidateHash, 'hex');
    const storedBuf = Buffer.from(storedHash, 'hex');
    if (candidateBuf.length === 0 || candidateBuf.length !== storedBuf.length) {
      return false;
    }
    return timingSafeEqual(candidateBuf, storedBuf);
  }

  generateSessionToken(): string {
    return randomBytes(32).toString('base64url');
  }

  hashSessionToken(rawToken: string): string {
    return createHmac('sha256', this.config.sessionSecret).update(rawToken).digest('hex');
  }
}
