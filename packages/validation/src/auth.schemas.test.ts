import assert from 'node:assert/strict';
import test from 'node:test';
import {
  loginSchema,
  registerSchema,
  sendOtpSchema,
  updateUserProfileSchema,
  verifyEmailSchema,
} from './auth.schemas';

test('registerSchema accepts valid input and normalizes email/username', () => {
  const result = registerSchema.safeParse({
    fullName: '  Ada Lovelace ',
    username: 'Ada_Lovelace ',
    countryCode: '+1',
    phoneNumber: '(415) 555-2671',
    email: ' ADA@Example.com ',
    password: 'Password123',
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.fullName, 'Ada Lovelace');
    assert.equal(result.data.username, 'ada_lovelace');
    assert.equal(result.data.email, 'ada@example.com');
  }
});

test('registerSchema rejects reserved usernames and invalid phone numbers', () => {
  const reserved = registerSchema.safeParse({
    fullName: 'Admin User',
    username: 'admin',
    countryCode: '+1',
    phoneNumber: '4155552671',
    email: 'admin@example.com',
    password: 'Password123',
  });
  assert.equal(reserved.success, false);

  const badPhone = registerSchema.safeParse({
    fullName: 'Ada Lovelace',
    username: 'ada_l',
    countryCode: '+1',
    phoneNumber: '12345',
    email: 'ada@example.com',
    password: 'Password123',
  });
  assert.equal(badPhone.success, false);
});

test('verifyEmailSchema requires 6 digits', () => {
  assert.equal(
    verifyEmailSchema.safeParse({ email: 'ada@example.com', otp: '123456' }).success,
    true,
  );
  assert.equal(
    verifyEmailSchema.safeParse({ email: 'ada@example.com', otp: '12345a' }).success,
    false,
  );
});

test('sendOtpSchema defaults purpose to EMAIL_VERIFICATION', () => {
  const res = sendOtpSchema.parse({ email: 'ada@example.com' });
  assert.equal(res.purpose, 'EMAIL_VERIFICATION');
});

test('loginSchema normalizes identifier', () => {
  const res = loginSchema.parse({ identifier: ' Ada@Example.COM ', password: 'secret' });
  assert.equal(res.identifier, 'ada@example.com');
});

test('updateUserProfileSchema validates URLs, bio length, and clears empty image URLs', () => {
  const valid = updateUserProfileSchema.parse({
    fullName: '  Grace Hopper ',
    username: 'Grace_H',
    bio: 'Compiler pioneer',
    avatarUrl: 'https://example.com/avatar.png',
    coverImageUrl: '',
  });

  assert.equal(valid.fullName, 'Grace Hopper');
  assert.equal(valid.username, 'grace_h');
  assert.equal(valid.avatarUrl, 'https://example.com/avatar.png');
  assert.equal(valid.coverImageUrl, null);

  assert.equal(
    updateUserProfileSchema.safeParse({ avatarUrl: 'javascript:alert(1)' }).success,
    false,
  );
  assert.equal(updateUserProfileSchema.safeParse({ bio: 'a'.repeat(161) }).success, false);
});
