import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),

  WEB_ORIGIN: z.url(),
  ISSUER: z.url(),
  AUDIENCE: z.string().default('club-apps'),

  ENCRYPTION_KEY: z
    .string()
    .refine((value) => Buffer.from(value, 'base64').length === 32, 'must be 32 bytes, base64'),
  INTERNAL_API_TOKEN: z.string().min(32),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z.string().min(1),

  ARGON2_MEMORY_KIB: z.coerce.number().default(65536),
  ARGON2_TIME_COST: z.coerce.number().default(3),

  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().default(300),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  JWKS_CACHE_SECONDS: z.coerce.number().default(300),
  KEY_NEXT_WAIT_SECONDS: z.coerce.number().default(600),
  KEY_ROTATION_DAYS: z.coerce.number().default(30),

  IP_LOGIN_LIMIT_PER_MINUTE: z.coerce.number().default(20),
  TRUST_PROXY: z.coerce.number().default(0),
  LOG_LEVEL: z.string().default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const config = parsed.data;

export const isProduction = config.NODE_ENV === 'production';
