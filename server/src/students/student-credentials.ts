import * as bcrypt from 'bcryptjs';
import { generateNamedPassword, generatePassword } from '../users/password.js';
import { encryptPassword } from './password-vault.js';

/** Eski kodlar (`TD-7K4M9`) hali ishlaydi; yangi o'quvchilarga filial bo'yicha oddiy login beriladi. */
export const ACCESS_CODE_PREFIX = 'TD-';
export const STUDENT_PASSWORD_LENGTH = 8;

/** Filial nomidan login boshi: "Shovot" → "shovot", "Yangibozor" → "yangibozor". Filialsiz bo'lsa "today". */
export function filialSlug(name: string | null | undefined): string {
  const slug = (name ?? '').toLowerCase().replace(/[ʻʼ'`’]/g, '').replace(/[^a-z0-9]/g, '');
  return slug || 'today';
}

/** Filial bo'yicha oddiy login: `shovotstudent1`, `shovotstudent2`, ... (keyingi bo'sh raqam). */
export function studentLogin(slug: string, n: number): string {
  return `${slug}student${n}`;
}

/** Shu filial loginlaridan eng katta raqamni topadi (katta-kichik harf farqsiz). */
export function nextLoginNumber(existing: string[], slug: string): number {
  const re = new RegExp(`^${slug}student(\\d+)$`, 'i');
  return existing.reduce((max, code) => { const m = re.exec(code); return m ? Math.max(max, Number(m[1])) : max; }, 0) + 1;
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
  const [info] = await db.query(
    `SELECT s.access_code AS "accessCode", f.name AS "filialName" FROM school_students s
       LEFT JOIN filials f ON f.id = COALESCE(s.filial_id, (SELECT g.filial_id FROM school_groups g WHERE g.id = s.group_id))
      WHERE s.id = $1`, [schoolStudentId]).then((r: unknown) => (Array.isArray((r as unknown[])[0]) ? (r as unknown[][])[0] : r) as Array<{ accessCode: string | null; filialName: string | null }>);
  if (!info) throw new Error('Öquvçi jurnal yozuvi topilmadi.');
  const slug = filialSlug(info.filialName);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const taken = await db.query(`SELECT access_code AS code FROM school_students WHERE access_code ILIKE $1`, [`${slug}student%`]);
    const codes = ((Array.isArray(taken[0]) ? taken[0] : taken) as Array<{ code: string }>).map((r) => r.code);
    const candidate = studentLogin(slug, nextLoginNumber(codes, slug) + attempt);
    // Tranzaksiya ichida noyob indeks buzilsa, butun tranzaksiya bekor bo'ladi, shuning uchun band kodni avval tekshiramiz.
    if (codes.some((c) => c.toLowerCase() === candidate)) continue;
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
