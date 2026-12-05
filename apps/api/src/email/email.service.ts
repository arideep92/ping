import { Injectable, Logger } from '@nestjs/common';
import type { OtpPurpose } from '@ping/shared';
import { Resend } from 'resend';
import { loadAppConfig } from '../config/env';

export interface SendOtpEmailParams {
  to: string;
  fullName: string;
  otp: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly config = loadAppConfig();
  private readonly resend: Resend | null;

  constructor() {
    this.resend = this.config.resendApiKey ? new Resend(this.config.resendApiKey) : null;
  }

  async sendOtpEmail(params: SendOtpEmailParams): Promise<boolean> {
    const isPasswordReset = params.purpose === 'PASSWORD_RESET';
    const subject = isPasswordReset ? 'Reset your Ping password' : 'Verify your Ping email address';
    const heading = isPasswordReset ? 'Password reset code' : 'Verify your email';
    const intro = isPasswordReset
      ? 'Use this 6-digit code to reset your Ping password:'
      : 'Use this 6-digit code to verify your email address for Ping:';

    const html = `
      <div style="background:#0a0b0d;color:#f4f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:32px 24px;">
        <div style="max-width:480px;margin:0 auto;background:#111318;border:1px solid #1f2430;border-radius:16px;padding:32px;">
          <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#f4f5f7;margin-bottom:16px;">
            <span style="color:#1d9bf0;">●</span> Ping
          </div>
          <h1 style="font-size:22px;font-weight:600;margin:0 0 12px;color:#ffffff;">${heading}</h1>
          <p style="font-size:15px;line-height:1.5;color:#a1a8b8;margin:0 0 24px;">
            Hi ${this.escapeHtml(params.fullName)},<br/><br/>${intro}
          </p>
          <div style="background:#0a0b0d;border:1px solid #263042;border-radius:12px;padding:18px;text-align:center;margin-bottom:24px;">
            <span style="font-size:32px;font-weight:700;letter-spacing:0.28em;color:#1d9bf0;font-family:monospace;">${params.otp}</span>
          </div>
          <p style="font-size:13px;line-height:1.5;color:#7a8394;margin:0;">
            This code expires in ${params.expiresInMinutes} minutes and can only be used once.
            If you did not request this, you can safely ignore this email.
          </p>
        </div>
      </div>
    `;

    const text = `Hi ${params.fullName},\n\n${intro}\n\n${params.otp}\n\nThis code expires in ${params.expiresInMinutes} minutes and can only be used once.`;

    if (!this.resend) {
      if (this.config.nodeEnv === 'production') {
        this.logger.error(
          'RESEND_API_KEY is not configured in production; email could not be sent',
        );
        return false;
      }
      // Never log OTPs in production. In local development without RESEND_API_KEY,
      // emit a development-only notice so local testing works without an API key.
      if (this.config.nodeEnv === 'development') {
        this.logger.warn(
          `[DEV EMAIL PREVIEW] RESEND_API_KEY not set. Simulated ${params.purpose} email to ${params.to} | OTP: ${params.otp}`,
        );
      }
      return true;
    }

    try {
      const result = await this.resend.emails.send({
        from: this.config.resendFromEmail,
        to: params.to,
        subject,
        html,
        text,
      });

      if (result.error) {
        this.logger.error(`Resend failed for ${params.purpose}: ${result.error.message}`);
        return false;
      }

      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown email error';
      this.logger.error(`Email delivery error: ${msg}`);
      return false;
    }
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
