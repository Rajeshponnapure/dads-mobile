import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGIN: z.string().default('*'),
  FIREBASE_PROJECT_ID: z.string().default('remote-assist-dev'),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().default(''),
  USE_FIREBASE_EMULATOR: z
    .string()
    .transform((v) => v === 'true')
    .default('false'),
  PAIRING_HASH_SECRET: z
    .string()
    .min(16)
    .default('dev-only-pairing-hash-secret-change-in-prod'),
  SESSION_TOKEN_SECRET: z
    .string()
    .min(16)
    .default('dev-only-session-token-secret-change-in-prod'),
  STUN_URLS: z.string().default('stun:stun.l.google.com:19302'),
  TURN_URLS: z.string().default(''),
  TURN_STATIC_AUTH_SECRET: z.string().default(''),
  TURN_USERNAME: z.string().default(''),
  TURN_CREDENTIAL: z.string().default(''),
  TURN_CREDENTIAL_TTL_SECONDS: z.coerce.number().int().min(60).max(86400).default(3600),
  MAX_DEVICES_PER_USER: z.coerce.number().int().min(1).max(20).default(5),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  return EnvSchema.parse(raw);
}

/**
 * SEC-OP-02: Paths redacted from Pino structured logs.
 */
export const LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  '*.password',
  '*.token',
  '*.idToken',
  '*.pushToken',
  '*.credential',
  '*.code',
  '*.sdp',
  '*.secret',
];
