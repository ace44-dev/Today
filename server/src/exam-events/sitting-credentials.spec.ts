import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { decryptPassword } from '../students/password-vault.js';
import { generateSittingCode, issueSittingCredentials } from './sitting-credentials.js';

describe('exam login credentials', () => {
  beforeAll(() => { process.env.JWT_SECRET ??= 'test-secret-for-sitting-credentials'; });

  it('makes a short code with no look-alike characters', () => {
    for (let i = 0; i < 200; i += 1) expect(generateSittingCode()).toMatch(/^IM-[A-HJKMNP-Z2-9]{5}$/);
  });

  it('gives every sitting its own code and a password that opens with the stored hash', async () => {
    const updates: unknown[][] = [];
    const db = { query: vi.fn(async (sql: string, params?: unknown[]) => { if (sql.startsWith('UPDATE')) updates.push(params ?? []); return sql.startsWith('SELECT') ? [] : undefined; }) };
    await issueSittingCredentials(db, [1, 2, 3]);
    expect(updates).toHaveLength(3);
    expect(new Set(updates.map((row) => row[1])).size).toBe(3);
    const [, code, hash, enc] = updates[0] as [number, string, string, string];
    const password = decryptPassword(enc) as string;
    expect(code).toMatch(/^IM-/);
    expect(password).toHaveLength(6);
    expect(await bcrypt.compare(password, hash)).toBe(true);
  });

  it('does nothing when there are no sittings', async () => {
    const db = { query: vi.fn() };
    await issueSittingCredentials(db, []);
    expect(db.query).not.toHaveBeenCalled();
  });
});
