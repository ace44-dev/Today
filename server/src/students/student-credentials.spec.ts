import { beforeAll, describe, expect, it, vi } from 'vitest';
import * as bcrypt from 'bcryptjs';
import { filialSlug, issueStudentCredentials, nextLoginNumber, STUDENT_PASSWORD_LENGTH, studentLogin } from './student-credentials.js';
import { decryptPassword } from './password-vault.js';

describe('filial bo‘yicha login', () => {
  it('filial nomidan oddiy boshlanish', () => {
    expect(filialSlug('Shovot')).toBe('shovot');
    expect(filialSlug('Yangibozor')).toBe('yangibozor');
    expect(filialSlug("Qo'shko'pir")).toBe('qoshkopir');
    expect(filialSlug(null)).toBe('today');
  });

  it('keyingi bo‘sh raqam', () => {
    expect(studentLogin('shovot', 3)).toBe('shovotstudent3');
    expect(nextLoginNumber([], 'shovot')).toBe(1);
    expect(nextLoginNumber(['shovotstudent1', 'ShovotStudent7', 'urganchstudent9', 'TD-AAAAA'], 'shovot')).toBe(8);
  });
});

describe('issueStudentCredentials', () => {
  beforeAll(() => { process.env.JWT_SECRET ||= 'test-secret'; });
  /** 1-so'rov: filial; 2-so'rov: band loginlar; keyin yozish (UPDATE). */
  const db = (filial: unknown[], taken: unknown[][], updated: unknown[] = [{ accessCode: 'shovotstudent1' }]) => {
    let first = true;
    return vi.fn(async (sql: string, _params?: unknown[]) => {
      if (sql.trimStart().startsWith('SELECT s.access_code') || (first && sql.includes('filialName'))) { first = false; return filial; }
      if (sql.startsWith('SELECT')) return taken.shift() ?? [];
      return updated;
    });
  };

  it('filial bo‘yicha login beradi, parol şifrlanib saqlanadi', async () => {
    const query = db([{ accessCode: null, filialName: 'Shovot' }], [[{ code: 'shovotstudent1' }, { code: 'shovotstudent2' }]], [{ accessCode: 'shovotstudent3' }]);
    const result = await issueStudentCredentials({ query }, 7);
    expect(result.accessCode).toBe('shovotstudent3');
    expect(result.password).toHaveLength(STUDENT_PASSWORD_LENGTH);
    const update = query.mock.calls.find(([sql]) => sql.startsWith('UPDATE'))!;
    expect(update[1]![0]).toBe(7);
    expect(update[1]![1]).toBe('shovotstudent3');
    expect(await bcrypt.compare(result.password, update[1]![2] as string)).toBe(true);
    // menejer ko'rishi uchun shifrlangan nusxa ham yoziladi va qaytarib ochiladi
    expect(decryptPassword(update[1]![3] as string)).toBe(result.password);
  });

  it('jurnal yozuvi topilmasa xato', async () => {
    const query = db([], []);
    await expect(issueStudentCredentials({ query }, 1)).rejects.toThrow('topilmadi');
  });
});
