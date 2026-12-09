import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const password = z.string()
  .refine((value) => value.isWellFormed(), 'Use valid Unicode characters')
  .refine((value) => Array.from(value).length >= 8, 'Use at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Use at most 72 UTF-8 bytes');

export const registerSchema = z.strictObject({
  fullName: z.string().trim().min(2).max(100),
  email,
  password,
  college: z.string().trim().min(2).max(250).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  graduationYear: z.number().int().min(1900).max(2100).optional(),
});

export const loginSchema = z.strictObject({ email, password });
