/**
 * Central environment/config loader.
 *
 * Load order (later overrides earlier):
 *   1. .env                              (local dev secrets/master key, git-ignored)
 *   2. config/environments/<ENV>.env     (non-secret, per-environment, committed)
 *   3. real OS/CI environment variables  (highest priority — CI secrets win)
 *
 * Every consumer (Playwright config, WebdriverIO config, fixtures, API client)
 * imports `env` from here instead of touching `process.env` directly, so
 * there is exactly one place that knows how environments are resolved and
 * exactly one place that validates required values are present.
 */
import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';
import { loadCredentials } from '../src/core/security/crypto.util.js';

const ENV_NAME = process.env.ENV ?? 'dev';

// 1. local overrides / secrets
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// 2. per-environment, non-secret config (does NOT override already-set vars)
dotenv.config({
  path: path.resolve(process.cwd(), `config/environments/${ENV_NAME}.env`),
  override: false,
});

const EnvSchema = z.object({
  ENV: z.enum(['dev', 'staging', 'prod']).default('dev'),
  WEB_BASE_URL: z.string().url(),
  API_BASE_URL: z.string().url(),
  MOBILE_APP_PACKAGE: z.string().min(1),
  DEFAULT_TIMEOUT_MS: z.coerce.number().positive().default(30000),
  PARALLEL_WORKERS: z.coerce.number().int().positive().default(4),
  RETRY_COUNT: z.coerce.number().int().min(0).default(2),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  CREDENTIALS_MASTER_KEY: z.string().min(16),
});

// Fail fast: a missing/invalid env var breaks config loading, not a random
// test 20 minutes into the run.
const parsed = EnvSchema.safeParse({ ENV: ENV_NAME, ...process.env });
if (!parsed.success) {
  throw new Error(
    `[env.config] Invalid/missing environment variables:\n${parsed.error.issues
      .map((i) => ` - ${i.path.join('.')}: ${i.message}`)
      .join('\n')}`,
  );
}

export const env = {
  ...parsed.data,
  credentials: loadCredentials(parsed.data.CREDENTIALS_MASTER_KEY),
};

export type Env = typeof env;
