/**
 * Credentials encryption utility.
 *
 * Design: real secrets (passwords, API tokens, DB conn strings) are NEVER
 * committed in plaintext. They live in `config/credentials.enc.json`
 * (git-committed, but AES-256 encrypted). The only plaintext secret is the
 * master key, which lives in `.env` locally (git-ignored) and as a CI
 * secret (GitHub Secrets / Azure Key Vault / Vault) in pipelines.
 *
 * Workflow:
 *   1. Author plaintext creds once in a temp file (never committed).
 *   2. Run `npm run secrets:encrypt` -> writes config/credentials.enc.json.
 *   3. Delete the temp plaintext file.
 *   4. At runtime, env.config.ts calls loadCredentials(masterKey) to decrypt
 *      in-memory only — decrypted values are never written back to disk
 *      and never logged (see logger.ts redaction).
 */
import fs from 'node:fs';
import path from 'node:path';
import CryptoJS from 'crypto-js';

const CREDENTIALS_FILE = path.resolve(process.cwd(), 'config/credentials.enc.json');

export type CredentialMap = Record<string, string>;

/** Encrypts a plaintext credential map with AES using the master key. */
export function encryptCredentials(plain: CredentialMap, masterKey: string): string {
  const json = JSON.stringify(plain);
  return CryptoJS.AES.encrypt(json, masterKey).toString();
}

/** Decrypts a ciphertext blob back into a credential map. Throws on bad key. */
export function decryptCredentials(cipherText: string, masterKey: string): CredentialMap {
  const bytes = CryptoJS.AES.decrypt(cipherText, masterKey);
  const json = bytes.toString(CryptoJS.enc.Utf8);
  if (!json) {
    throw new Error(
      '[crypto.util] Failed to decrypt credentials — wrong CREDENTIALS_MASTER_KEY or corrupted file.',
    );
  }
  return JSON.parse(json) as CredentialMap;
}

/** Reads config/credentials.enc.json and returns the decrypted map. */
export function loadCredentials(masterKey: string): CredentialMap {
  if (!fs.existsSync(CREDENTIALS_FILE)) {
    // Not fatal: some environments/CI jobs (e.g. lint-only) never need creds.
    return {};
  }
  const cipherText = fs.readFileSync(CREDENTIALS_FILE, 'utf-8').trim();
  return decryptCredentials(cipherText, masterKey);
}

/** Writes an encrypted credential map to config/credentials.enc.json. */
export function saveCredentials(plain: CredentialMap, masterKey: string): void {
  const cipherText = encryptCredentials(plain, masterKey);
  fs.writeFileSync(CREDENTIALS_FILE, cipherText, 'utf-8');
}
