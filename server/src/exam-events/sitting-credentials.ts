import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { encryptPassword } from '../students/password-vault.js';
import { generatePassword } from '../users/password.js';

/** Belgilar o'xshash harflarsiz (0/O, 1/I/L): planshetda qo'lda terish uchun qulay. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const SITTING_CODE_PREFIX = 'IM-';
export const SITTING_PASSWORD_LENGTH = 6;

type Db = { query: (sql: string, params?: unknown[]) => Promise<any> };

/** Masalan `IM-7K4M9`. */
export function generateSittingCode(): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return `${SITTING_CODE_PREFIX}${code}`;
}

/**
 * Login-paroli yo'q yozuvlarga (`sittingIds`) yangi imtihon login-paroli beradi; allaqachon borlarga tegmaydi.
 * Kodlar bir-biridan va bazadagilardan farq qiladi.
 */
export async function issueSittingCredentials(db: Db, sittingIds: number[]): Promise<void> {
  if (!sittingIds.length) return;
  const taken = new Set<string>(((await db.query(`SELECT upper(login_code) AS code FROM exam_sittings WHERE login_code IS NOT NULL`)) as { code: string }[]).map((row) => row.code));
  for (const id of sittingIds) {
    let code = generateSittingCode();
    while (taken.has(code)) code = generateSittingCode();
    taken.add(code);
    const password = generatePassword(SITTING_PASSWORD_LENGTH);
    await db.query(
      `UPDATE exam_sittings SET login_code = $2, password_hash = $3, password_enc = $4 WHERE id = $1 AND login_code IS NULL`,
      [id, code, await bcrypt.hash(password, 8), encryptPassword(password)]);
  }
}
