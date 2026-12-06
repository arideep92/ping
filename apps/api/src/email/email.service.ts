import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { OtpPurpose } from '@ping/shared';
import nodemailer, { type Transporter } from 'nodemailer';
import { loadSmtpConfig, type SmtpConfig } from '../config/env';

export interface SendOtpEmailParams {
  to: string;
  fullName: string;
  otp: string;
  purpose: OtpPurpose;
  expiresInMinutes: number;
}

export type SmtpTransporterLike = Pick<Transporter, 'sendMail' | 'verify'>;

@Injectable()
export class EmailService implements OnModuleInit {
  private readonly logger = new Logger(EmailService.name);
  private readonly nodeEnv = process.env['NODE_ENV'] ?? 'development';
  private config: SmtpConfig;
  private transporter: SmtpTransporterLike | null;

  constructor() {
    this.config = loadSmtpConfig();
    this.transporter = this.createTransporter(this.config);
  }

  private createTransporter(config: SmtpConfig): SmtpTransporterLike | null {
    if (!config.isConfigured) {
      return null;
    }

    return nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: {
        user: config.user,
        pass: config.pass,
      },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    });
  }

  /**
   * Allows tests to inject a mocked transporter and config without touching real SMTP.
   */
  configureForTesting(config: SmtpConfig, transporter: SmtpTransporterLike | null): void {
    this.config = config;
    this.transporter = transporter;
  }

  async onModuleInit(): Promise<void> {
    if (!this.transporter || this.nodeEnv === 'test') {
      return;
    }
    try {
      await this.transporter.verify();
      this.logger.log(`SMTP transport verified (${this.config.host}:${this.config.port})`);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown SMTP verify error';
      this.logger.warn(`SMTP transport verification failed on startup: ${msg}`);
    }
  }

  async sendOtpEmail(params: SendOtpEmailParams): Promise<boolean> {
    const isPasswordReset = params.purpose === 'PASSWORD_RESET';
    const subject = isPasswordReset ? 'Reset your Ping password' : 'Verify your Ping email address';
    const heading = isPasswordReset ? 'Password reset code' : 'Verify your email';
    const intro = isPasswordReset
      ? 'Use the 6-digit verification code below to reset your Ping password:'
      : 'Use the 6-digit verification code below to verify your email address for Ping:';

    const safeName = this.escapeHtml(params.fullName);
    const safeOtp = this.escapeHtml(params.otp);

    const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#0d0e11;color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#15171c;border:1px solid #262932;border-radius:16px;padding:32px;">
            <tr>
              <td style="padding-bottom:20px;font-size:18px;font-weight:700;letter-spacing:-0.02em;color:#ffffff;">
                <span style="display:inline-block;width:10px;height:10px;border-radius:999px;background-color:#ff4d2d;margin-right:8px;vertical-align:middle;"></span>
                Ping
              </td>
            </tr>
            <tr>
              <td style="font-size:22px;font-weight:700;line-height:1.3;color:#ffffff;padding-bottom:12px;">
                ${heading}
              </td>
            </tr>
            <tr>
              <td style="font-size:15px;line-height:1.6;color:#b4bac6;padding-bottom:24px;">
                Hi ${safeName},<br /><br />
                ${intro}
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-bottom:24px;">
                <div style="background-color:#0d0e11;border:1px solid #2e323d;border-radius:12px;padding:18px 24px;text-align:center;">
                  <span style="font-size:32px;font-weight:700;letter-spacing:0.28em;color:#ff4d2d;font-family:'SFMono-Regular',Consolas,'Liberation Mono',Menlo,monospace;">
                    ${safeOtp}
                  </span>
                </div>
              </td>
            </tr>
            <tr>
              <td style="font-size:13px;line-height:1.6;color:#858d9e;border-top:1px solid #262932;padding-top:18px;">
                This code expires in <strong style="color:#f3f4f6;">${params.expiresInMinutes} minutes</strong> and can only be used once.
                If you did not request this email, you can safely ignore it.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    const text = [
      `Hi ${params.fullName},`,
      '',
      intro,
      '',
      params.otp,
      '',
      `This code expires in ${params.expiresInMinutes} minutes and can only be used once.`,
      'If you did not request this email, you can safely ignore it.',
    ].join('\n');

    if (!this.transporter || !this.config.isConfigured) {
      if (this.nodeEnv === 'production') {
        this.logger.error(
          'SMTP credentials are not configured in production; OTP email could not be sent.',
        );
        return false;
      }
      this.logger.warn(
        `SMTP not configured in ${this.nodeEnv}; skipping ${params.purpose} email delivery.`,
      );
      return true;
    }

    try {
      await this.transporter.sendMail({
        from: this.config.from,
        to: params.to,
        subject,
        html,
        text,
      });
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown SMTP error';
      this.logger.error(`SMTP email delivery failed for ${params.purpose}: ${msg}`);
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
