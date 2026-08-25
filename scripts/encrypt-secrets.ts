/**
 * CLI helper: encrypts a plaintext credentials file into
 * config/credentials.enc.json.
 *
 * Usage:
 *   1. Create a temp file, e.g. ./secrets.plain.json (git-ignored):
 *        { "QA_USER_PASSWORD": "S3cret!", "PAYMENT_API_KEY": "sk_test_xxx" }
 *   2. CREDENTIALS_MASTER_KEY=<key> npx tsx scripts/encrypt-secrets.ts ./secrets.plain.json
 *   3. Delete secrets.plain.json. Commit only config/credentials.enc.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { saveCredentials } from '../src/core/security/crypto.util.js';

const inputFile = process.argv[2];
const masterKey = process.env.CREDENTIALS_MASTER_KEY;

if (!inputFile) {
  console.error('Usage: tsx scripts/encrypt-secrets.ts <path-to-plaintext-json>');
  process.exit(1);
}
if (!masterKey) {
  console.error('Missing CREDENTIALS_MASTER_KEY env var.');
  process.exit(1);
}

const plain = JSON.parse(fs.readFileSync(path.resolve(inputFile), 'utf-8'));
saveCredentials(plain, masterKey);

console.log('✅ Encrypted credentials written to config/credentials.enc.json');
console.log('⚠️  Now delete the plaintext file:', inputFile);
