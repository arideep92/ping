import assert from 'node:assert/strict';
import test from 'node:test';
import { loadSmtpConfig, type SmtpConfig } from '../config/env';
import { EmailService, type SmtpTransporterLike } from './email.service';

void test('loadSmtpConfig validates defaults, ports, partial auth, and production requirements', () => {
  const devDefault = loadSmtpConfig({ NODE_ENV: 'development' });
  assert.equal(devDefault.host, 'smtp.gmail.com');
  assert.equal(devDefault.port, 587);
  assert.equal(devDefault.secure, false);
  assert.equal(devDefault.isConfigured, false);

  assert.throws(() => loadSmtpConfig({ SMTP_PORT: 'not-a-number' }));
  assert.throws(() => loadSmtpConfig({ SMTP_PORT: '70000' }));
  assert.throws(() => loadSmtpConfig({ SMTP_SECURE: 'yes' }));
  assert.throws(() => loadSmtpConfig({ SMTP_USER: 'ping@gmail.com', SMTP_PASS: '' }));
  assert.throws(() => loadSmtpConfig({ SMTP_USER: '', SMTP_PASS: 'app-pass' }));

  assert.throws(() =>
    loadSmtpConfig({
      NODE_ENV: 'production',
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_SECURE: 'false',
      SMTP_USER: '',
      SMTP_PASS: '',
    }),
  );

  const valid = loadSmtpConfig({
    NODE_ENV: 'production',
    SMTP_HOST: 'smtp.gmail.com',
    SMTP_PORT: '587',
    SMTP_SECURE: 'false',
    SMTP_USER: 'ping@gmail.com',
    SMTP_PASS: 'super-secret-app-pass',
    SMTP_FROM: 'Ping <ping@gmail.com>',
  });
  assert.equal(valid.isConfigured, true);
  assert.equal(valid.from, 'Ping <ping@gmail.com>');
});

void test('EmailService sends OTP HTML & text emails via mocked Nodemailer transport', async () => {
  const sentMessages: Array<Record<string, unknown>> = [];
  const config: SmtpConfig = {
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: 'ping@gmail.com',
    pass: 'secret-app-password',
    from: 'Ping <ping@gmail.com>',
    isConfigured: true,
  };

  const mockTransporter: SmtpTransporterLike = {
    verify: async () => true as const,
    sendMail: async (mailOptions: Record<string, unknown>) => {
      sentMessages.push(mailOptions);
      return { messageId: 'mock-msg-1' } as never;
    },
  };

  const service = new EmailService();
  service.configureForTesting(config, mockTransporter);

  const ok = await service.sendOtpEmail({
    to: 'ada@example.com',
    fullName: 'Ada <Lovelace>',
    otp: '482910',
    purpose: 'EMAIL_VERIFICATION',
    expiresInMinutes: 5,
  });

  assert.equal(ok, true);
  assert.equal(sentMessages.length, 1);
  assert.equal(sentMessages[0]!['from'], 'Ping <ping@gmail.com>');
  assert.equal(sentMessages[0]!['to'], 'ada@example.com');
  assert.equal(sentMessages[0]!['subject'], 'Verify your Ping email address');

  const html = String(sentMessages[0]!['html']);
  const text = String(sentMessages[0]!['text']);
  assert.ok(html.includes('482910'));
  assert.ok(html.includes('5 minutes'));
  assert.ok(html.includes('Ada &lt;Lovelace&gt;'));
  assert.ok(html.includes('safely ignore it'));
  assert.ok(text.includes('482910'));
  assert.ok(text.includes('5 minutes'));
});

void test('EmailService handles SMTP failures and missing configuration safely', async () => {
  const config: SmtpConfig = {
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: 'ping@gmail.com',
    pass: 'secret-app-password',
    from: 'Ping <ping@gmail.com>',
    isConfigured: true,
  };

  const failingTransporter: SmtpTransporterLike = {
    verify: async () => true as const,
    sendMail: async () => {
      throw new Error('535 5.7.8 Username and Password not accepted');
    },
  };

  const service = new EmailService();
  service.configureForTesting(config, failingTransporter);

  const failed = await service.sendOtpEmail({
    to: 'ada@example.com',
    fullName: 'Ada Lovelace',
    otp: '123456',
    purpose: 'PASSWORD_RESET',
    expiresInMinutes: 5,
  });
  assert.equal(failed, false);

  // Missing config in test/development returns true without failing startup
  const unconfigured: SmtpConfig = {
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    user: '',
    pass: '',
    from: 'Ping <noreply@ping.app>',
    isConfigured: false,
  };
  service.configureForTesting(unconfigured, null);
  const devResult = await service.sendOtpEmail({
    to: 'ada@example.com',
    fullName: 'Ada Lovelace',
    otp: '654321',
    purpose: 'EMAIL_VERIFICATION',
    expiresInMinutes: 5,
  });
  assert.equal(devResult, true);
});
