import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { encryptPassword } from '../students/password-vault.js';
import { generatePassword } from '../users/password.js';

/** O'xshash belgilarsiz (0/O, 1/I/L): planshetda qo'lda terish uchun qulay. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const STAFF_CODE_PREFIX = 'XM-';
export const STAFF_PASSWORD_LENGTH = 6;

type Db = { query: (sql: string, params?: unknown[]) => Promise<any> };

/** Masalan `XM-7K4M9`. */
export function generateStaffCode(): string {
  let code = '';
  for (let i = 0; i < 5; i += 1) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return `${STAFF_CODE_PREFIX}${code}`;
}

/** Kod va paroli yo'q tayinlashlarga yangi kod va parol beradi; borlarga tegmaydi. */
export async function issueAssignmentCredentials(db: Db, assignmentIds: number[]): Promise<void> {
  if (!assignmentIds.length) return;
  const taken = new Set<string>(((await db.query(`SELECT upper(login_code) AS code FROM hr_exam_assignments WHERE login_code IS NOT NULL`)) as { code: string }[]).map((row) => row.code));
  for (const id of assignmentIds) {
    let code = generateStaffCode();
    while (taken.has(code)) code = generateStaffCode();
    taken.add(code);
    const password = generatePassword(STAFF_PASSWORD_LENGTH);
    await db.query(
      `UPDATE hr_exam_assignments SET login_code = $2, password_hash = $3, password_enc = $4 WHERE id = $1 AND login_code IS NULL`,
      [id, code, await bcrypt.hash(password, 8), encryptPassword(password)]);
  }
}
