import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { encryptPassword } from '../students/password-vault.js';
import { generatePassword } from '../users/password.js';

/** O'xshash belgilarsiz (0/O, 1/I/L): planshetda qo'lda terish uchun qulay. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const STAFF_CODE_PREFIX = 'XD-';
export const STAFF_PASSWORD_LENGTH = 6;

type Db = { query: (sql: string, params?: unknown[]) => Promise<any> };

/** Masalan `XD-7K4M9`. */
export function generateStaffCode(): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return `${STAFF_CODE_PREFIX}${code}`;
}

/**
 * Xodimning doimiy imtihon kirish kodi va paroli (o'quvchi kabineti kabi, bir marta beriladi).
 * Kodi yo'q xodimlarga beradi, borlarga tegmaydi; `regeneratePassword` faqat parolni yangilaydi.
 */
export async function issueEmployeeCredentials(db: Db, employeeIds: number[], regeneratePassword = false): Promise<void> {
  if (!employeeIds.length) return;
  const taken = new Set<string>(((await db.query(`SELECT upper(exam_code) AS code FROM employees WHERE exam_code IS NOT NULL`)) as { code: string }[]).map((row) => row.code));
  for (const id of employeeIds) {
    const password = generatePassword(STAFF_PASSWORD_LENGTH);
    const hash = await bcrypt.hash(password, 8);
    const enc = encryptPassword(password);
    if (regeneratePassword) {
      await db.query(`UPDATE employees SET exam_password_hash = $2, exam_password_enc = $3, kiosk_token_hash = NULL WHERE id = $1 AND exam_code IS NOT NULL`, [id, hash, enc]);
      continue;
    }
    let code = generateStaffCode();
    while (taken.has(code)) code = generateStaffCode();
    taken.add(code);
    await db.query(`UPDATE employees SET exam_code = $2, exam_password_hash = $3, exam_password_enc = $4 WHERE id = $1 AND exam_code IS NULL`, [id, code, hash, enc]);
  }
}
