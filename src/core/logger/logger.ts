/**
 * Shared structured logger (pino).
 *
 * - One instance, imported everywhere instead of `console.log` (enforced by
 *   the `no-console` ESLint rule) so every test run produces consistent,
 *   parseable logs.
 * - Redacts known-sensitive keys so credentials never leak into logs/CI
 *   output/Allure attachments even if a test accidentally logs an object
 *   that contains them.
 * - Pretty-printed in local/dev runs, JSON lines in CI (easier to ship to a
 *   log aggregator / attach as evidence).
 */
import pino from 'pino';

const isCI = process.env.CI === 'true';

export const logger = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  redact: {
    paths: [
      'password',
      '*.password',
      'token',
      '*.token',
      'apiKey',
      '*.apiKey',
      'authorization',
      '*.authorization',
      'headers.authorization',
    ],
    censor: '***REDACTED***',
  },
  transport: isCI
    ? undefined // plain JSON lines in CI -> easy to capture as a log-file artifact
    : {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
      },
});

/** Scoped child logger so log lines are traceable to the test that emitted them. */
export function loggerFor(testName: string) {
  return logger.child({ test: testName });
}
