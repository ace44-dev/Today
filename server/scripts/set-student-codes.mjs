/**
 * Barcha school_students uchun Telegram cabinet login kodi va parolini bir martalik beradi.
 *   node scripts/set-student-codes.mjs            # kod/parol yo'q o'quvchilarga beradi
 *   node scripts/set-student-codes.mjs --reset    # barcha kod/parollarni qayta tiklaydi
 *
 * Parol: demo1234 (hashlanadi). Kod: sinf raqami + id, masalan 7S-009.
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import pg from 'pg';

const { Client } = pg;
const reset = process.argv.includes('--reset');

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

const PASSWORD = 'demo1234';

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

const hash = await bcrypt.hash(PASSWORD, 12);
const out = [];
for (const student of rows) {
  const code = codeFor(student);
  await client.query(
    `UPDATE school_students SET access_code = $2, password_hash = $3 WHERE id = $1`,
    [student.id, code, hash],
  );
  out.push(`${code}\t${PASSWORD}\t${student.fullName} (${student.grade})`);
}

console.log(`Yangilangan o'quvchilar: ${out.length}`);
for (const line of out) console.log(line);
await client.end();
