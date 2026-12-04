import { z } from 'zod';

export const emailSchema = z.string().trim().max(254).toLowerCase().pipe(z.email());

export const passwordSchema = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters');

/** Raw tokens from links and cookies (base64url). */
export const tokenSchema = z.string().min(20).max(200);

export const totpCodeSchema = z.string().regex(/^\d{6}$/, 'Code must be 6 digits');
