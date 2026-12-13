/**
 * Barcha school_students uchun Telegram cabinet login kodi va parolini bir martalik beradi.
 *   node scripts/set-student-codes.mjs            # kod/parol yo'q o'quvchilarga beradi
 *   node scripts/set-student-codes.mjs --reset    # barcha kod/parollarni qayta tiklaydi
 *   node scripts/set-student-codes.mjs --random   # har o'quvchiga alohida tasodifiy parol (productionda shu avtomatik)
 *
 * Kod: sinf raqami + id, masalan 7S-009. Standart parol: demo1234 (faqat development, hammaga bir xil).
 * `--random` yoki NODE_ENV=production: har o'quvchiga alohida 8 belgili parol beriladi va ro'yxat faqat shu yerda
 * (konsolga) chiqadi, bazada faqat hash saqlanadi. Ro'yxatni saqlab, o'quvchilarga/ota-onalarga yetkazing.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import pg from 'pg';

const { Client } = pg;
const reset = process.argv.includes('--reset');
const random = process.argv.includes('--random') || process.env.NODE_ENV === 'production';

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

const PASSWORD = 'demo1234';
// Chalkashmaydigan harflar va raqamlar (0/O, 1/l/I yo'q).
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const randomPassword = () => Array.from(randomBytes(8), (byte) => ALPHABET[byte % ALPHABET.length]).join('');

function codeFor(student) {
  const digits = (student.grade || '').match(/\d+/)?.[0] ?? '';
  const prefix = digits ? `${digits}S` : 'OQ';
  return `${prefix}-${String(student.id).padStart(3, '0')}`;
}

await client.connect();
const { rows } = await client.query(
  reset
    ? `SELECT id, full_name AS "fullName", grade FROM school_students WHERE is_active = true ORDER BY id`
    : `SELECT id, full_name AS "fullName", grade FROM school_students
       WHERE is_active = true AND (access_code IS NULL OR password_hash IS NULL) ORDER BY id`,
);

const sharedHash = random ? null : await bcrypt.hash(PASSWORD, 12);
const out = [];
for (const student of rows) {
  const code = codeFor(student);
  const password = random ? randomPassword() : PASSWORD;
  const hash = random ? await bcrypt.hash(password, 10) : sharedHash;
  await client.query(
    `UPDATE school_students SET access_code = $2, password_hash = $3 WHERE id = $1`,
    [student.id, code, hash],
  );
  out.push(`${code}\t${password}\t${student.fullName} (${student.grade})`);
}

console.log(`Yangilangan o'quvchilar: ${out.length}`);
for (const line of out) console.log(line);
await client.end();
