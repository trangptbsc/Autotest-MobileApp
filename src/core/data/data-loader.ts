/**
 * Static data-driven testing loader — reads fixed test datasets (JSON/CSV)
 * from test-data/ so the same test spec runs once per row, e.g.:
 *
 *   for (const row of loadJson<LoginCase>('test-data/login-cases.json')) {
 *     test(`login - ${row.description}`, async ({ page }) => { ... });
 *   }
 *
 * Use data-loader for fixed/boundary/negative cases you want reviewable in
 * a PR diff; use data-factory for dynamically generated, collision-free data.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';

export function loadJson<T>(relativePath: string): T[] {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return JSON.parse(raw) as T[];
}

/** Like loadJson, but for config-shaped files that are a single object, not an array of rows. */
export function loadJsonObject<T>(relativePath: string): T {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return JSON.parse(raw) as T;
}

export function loadCsv<T extends Record<string, string>>(relativePath: string): T[] {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const raw = fs.readFileSync(fullPath, 'utf-8');
  return parse(raw, { columns: true, skip_empty_lines: true, trim: true }) as T[];
}
