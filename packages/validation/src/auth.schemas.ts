import {
  AUTH_CONSTANTS,
  RESERVED_USERNAMES,
  normalizeCountryCode,
  normalizePhoneNumber,
} from '@ping/shared';
import { z } from 'zod';

export const fullNameSchema = z
  .string()
  .trim()
  .min(
    AUTH_CONSTANTS.FULL_NAME_MIN_LENGTH,
    `Full name must be at least ${AUTH_CONSTANTS.FULL_NAME_MIN_LENGTH} characters`,
  )
  .max(
    AUTH_CONSTANTS.FULL_NAME_MAX_LENGTH,
    `Full name must be at most ${AUTH_CONSTANTS.FULL_NAME_MAX_LENGTH} characters`,
  );

export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(
    AUTH_CONSTANTS.USERNAME_MIN_LENGTH,
    `Username must be at least ${AUTH_CONSTANTS.USERNAME_MIN_LENGTH} characters`,
  )
  .max(
    AUTH_CONSTANTS.USERNAME_MAX_LENGTH,
    `Username must be at most ${AUTH_CONSTANTS.USERNAME_MAX_LENGTH} characters`,
  )
  .regex(/^[a-z0-9_]+$/, 'Username can only contain lowercase letters, numbers, and underscores')
  .refine((val) => !RESERVED_USERNAMES.has(val), {
    message: 'This username is reserved',
  });

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(254, 'Email address is too long');

export const passwordSchema = z
  .string()
  .min(
    AUTH_CONSTANTS.PASSWORD_MIN_LENGTH,
    `Password must be at least ${AUTH_CONSTANTS.PASSWORD_MIN_LENGTH} characters`,
  )
  .max(
    AUTH_CONSTANTS.PASSWORD_MAX_LENGTH,
    `Password must be at most ${AUTH_CONSTANTS.PASSWORD_MAX_LENGTH} characters`,
  )
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const countryCodeSchema = z
  .string()
  .trim()
  .refine((val) => normalizeCountryCode(val) !== null, {
    message: 'Enter a valid country code (e.g. +1)',
  });

export const otpSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^\\d{${AUTH_CONSTANTS.OTP_LENGTH}}$`), {
    message: `Enter the ${AUTH_CONSTANTS.OTP_LENGTH}-digit verification code`,
  });

export const clientTypeSchema = z.enum(['web', 'mobile']).optional();

export const registerSchema = z
  .object({
    fullName: fullNameSchema,
    username: usernameSchema,
    countryCode: countryCodeSchema,
    phoneNumber: z.string().trim().min(4, 'Enter a valid phone number').max(30),
    email: emailSchema,
    password: passwordSchema,
  })
  .superRefine((data, ctx) => {
    const normalized = normalizePhoneNumber(data.countryCode, data.phoneNumber);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phoneNumber'],
        message: 'Enter a valid phone number for the selected country code',
      });
    }
  });

export const sendOtpSchema = z.object({
  email: emailSchema,
  purpose: z.enum(['EMAIL_VERIFICATION', 'PASSWORD_RESET']).default('EMAIL_VERIFICATION'),
});

export const verifyEmailSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
  clientType: clientTypeSchema,
});

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, 'Email or username is required')
    .max(254, 'Identifier is too long'),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(AUTH_CONSTANTS.PASSWORD_MAX_LENGTH, 'Invalid password'),
  clientType: clientTypeSchema,
});

export const bioSchema = z
  .string()
  .trim()
  .max(
    AUTH_CONSTANTS.BIO_MAX_LENGTH,
    `Bio must be at most ${AUTH_CONSTANTS.BIO_MAX_LENGTH} characters`,
  );

export const imageUrlSchema = z
  .union([
    z.literal(''),
    z.null(),
    z
      .string()
      .trim()
      .max(AUTH_CONSTANTS.IMAGE_URL_MAX_LENGTH, 'Image URL is too long')
      .url('Enter a valid URL starting with http:// or https://')
      .refine((url) => /^https?:\/\//i.test(url), {
        message: 'Image URL must use http:// or https://',
      }),
  ])
  .transform((val) => (val === '' || val === null ? null : val));

export const updateProfileSchema = z.object({
  fullName: fullNameSchema.optional(),
  bio: bioSchema.optional(),
  profileCompleted: z.boolean().optional(),
});

export const updateUserProfileSchema = z.object({
  fullName: fullNameSchema.optional(),
  username: usernameSchema.optional(),
  bio: z.union([bioSchema, z.null()]).optional(),
  avatarUrl: imageUrlSchema.optional(),
  avatarFileId: z.string().trim().max(256).nullable().optional(),
  coverImageUrl: imageUrlSchema.optional(),
  coverImageFileId: z.string().trim().max(256).nullable().optional(),
});

export const checkUsernameSchema = z.object({
  username: usernameSchema,
});

export const followPaginationQuerySchema = z.object({
  cursor: z.string().trim().min(1).max(128).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
});

export const confirmPasswordResetSchema = z.object({
  email: emailSchema,
  otp: otpSchema,
  newPassword: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateUserProfileInput = z.infer<typeof updateUserProfileSchema>;
export type CheckUsernameInput = z.infer<typeof checkUsernameSchema>;
export type FollowPaginationQueryInput = z.infer<typeof followPaginationQuerySchema>;
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>;
export type ConfirmPasswordResetInput = z.infer<typeof confirmPasswordResetSchema>;
