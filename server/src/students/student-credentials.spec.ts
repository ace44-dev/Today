import { describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { ACCESS_CODE_LENGTH, ACCESS_CODE_PREFIX, generateAccessCode, issueStudentCredentials, STUDENT_PASSWORD_LENGTH } from './student-credentials.js';

describe('generateAccessCode', () => {
  it('TD- va 5 ta o‘xshash belgisiz harf yoki raqam', () => {
    for (let i = 0; i < 200; i += 1) {
      const code = generateAccessCode();
      expect(code.startsWith(ACCESS_CODE_PREFIX)).toBe(true);
      expect(code).toMatch(new RegExp(`^TD-[A-HJKMNP-Z2-9]{${ACCESS_CODE_LENGTH}}$`));
    }
  });
});

describe('issueStudentCredentials', () => {
  /** Birinchi so'rov: kod bandmi (SELECT), ikkinchisi: yozish (UPDATE). */
  const db = (taken: unknown[][], updated: unknown[] = [{ accessCode: 'TD-AAAAA' }]) => {
    const query = vi.fn(async (sql: string, _params?: unknown[]) => (sql.startsWith('SELECT') ? (taken.shift() ?? []) : updated));
    return query;
  };

  it('parol shifrlanib saqlanadi, ochiq ko‘rinishi faqat qaytadi', async () => {
    const query = db([[]]);
    const result = await issueStudentCredentials({ query }, 7);
    expect(result.accessCode).toBe('TD-AAAAA');
    expect(result.password).toHaveLength(STUDENT_PASSWORD_LENGTH);
    const update = query.mock.calls.find(([sql]) => sql.startsWith('UPDATE'))!;
    expect(update[1]![0]).toBe(7);
    expect(update[1]![2]).not.toBe(result.password);
    expect(await bcrypt.compare(result.password, update[1]![2] as string)).toBe(true);
  });

  it('kod band bo‘lsa boshqa kod tanlanadi (yozishgacha tekshiriladi)', async () => {
    const query = db([[{ '?column?': 1 }], []]);
    await issueStudentCredentials({ query }, 1);
    expect(query.mock.calls.filter(([sql]) => sql.startsWith('SELECT'))).toHaveLength(2);
    expect(query.mock.calls.filter(([sql]) => sql.startsWith('UPDATE'))).toHaveLength(1);
  });

  it('jurnal yozuvi topilmasa xato', async () => {
    const query = db([[]], []);
    await expect(issueStudentCredentials({ query }, 1)).rejects.toThrow('topilmadi');
  });
});
