import { describe, it, expect } from 'vitest';
import { encryptSecret, decryptSecret, redactSecrets } from '../utils/crypto';

describe('Crypto & Secret Redaction', () => {
  it('encrypts and decrypts secrets symmetrically using AES-256-GCM', () => {
    const plain = 'super-secret-aws-key-12345';
    const encrypted = encryptSecret(plain);
    expect(encrypted).not.toBe(plain);
    expect(encrypted.split(':')).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(plain);
  });

  it('redacts known secrets and token patterns from log lines', () => {
    const line = 'Cloning https://user:ghp_1234567890abcdef@github.com/org/repo.git with AKIAIOSFODNN7EXAMPLE';
    const redacted = redactSecrets(line, ['my-db-password']);
    expect(redacted).not.toContain('ghp_1234567890abcdef');
    expect(redacted).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(redacted).toContain('***REDACTED***'.length > 0 ? '***' : '');
  });
});
