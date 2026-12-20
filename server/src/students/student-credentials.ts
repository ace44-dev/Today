import { randomInt } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { generateNamedPassword, generatePassword } from '../users/password.js';
import { encryptPassword } from './password-vault.js';

/** Kirish kodi belgilari: o'xshash belgilarsiz (0/O, 1/I/L), katta harf va raqam. */
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const ACCESS_CODE_PREFIX = 'TD-';
export const ACCESS_CODE_LENGTH = 5;
export const STUDENT_PASSWORD_LENGTH = 8;

/** Masalan `TD-7K4M9`. Takrorlanmasligi bazadagi noyob indeks bilan kafolatlanadi (takror bo'lsa qayta uriniladi). */
export function generateAccessCode(): string {
  let code = '';
  for (let i = 0; i < ACCESS_CODE_LENGTH; i += 1) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return `${ACCESS_CODE_PREFIX}${code}`;
}

export type StudentCredentials = { accessCode: string; password: string };

type Db = { query: (sql: string, params?: unknown[]) => Promise<any> };

/**
 * Jurnal yozuviga (`school_students`) kirish kodi va yangi parol beradi. Kod allaqachon bor bo'lsa, o'zgarmaydi (faqat parol almashadi).
 * Parol bazada bcrypt xesh (kirish uchun) va AES shifrlangan nusxa (menejer ko'rishi uchun) ko'rinishida saqlanadi.
 */
export async function issueStudentCredentials(db: Db, schoolStudentId: number, fullName?: string): Promise<StudentCredentials> {
  const password = fullName ? generateNamedPassword(fullName, STUDENT_PASSWORD_LENGTH) : generatePassword(STUDENT_PASSWORD_LENGTH);
  const passwordHash = await bcrypt.hash(password, 10);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = generateAccessCode();
    // Tranzaksiya ichida noyob indeks buzilsa, butun tranzaksiya bekor bo'ladi, shuning uchun band kodni avval tekshiramiz.
    const taken = await db.query(`SELECT 1 FROM school_students WHERE access_code = $1`, [candidate]);
    if ((Array.isArray(taken[0]) ? taken[0] : taken).length > 0) continue;
    const rows = await db.query(
      `UPDATE school_students SET access_code = COALESCE(access_code, $2), password_hash = $3, password_enc = $4 WHERE id = $1 RETURNING access_code AS "accessCode"`,
      [schoolStudentId, candidate, passwordHash, encryptPassword(password)],
    );
    const row = Array.isArray(rows[0]) ? rows[0][0] : rows[0];
    if (!row) throw new Error('Öquvçi jurnal yozuvi topilmadi.');
    return { accessCode: row.accessCode, password };
  }
  throw new Error('Kiriş kodini yaratib bölmadi, qayta urinib köring.');
}
