/**
 * Xodim (yoki o'qituvchi) parolini almashtiradi.
 *
 *   EMAIL=nashriyot@gmail.com NEW_PASSWORD='kamida-12-belgi' node scripts/set-password.mjs
 *
 * Parol ekranga chiqarilmaydi. Foydalanuvchi bo'lmasa, hech narsa o'zgarmaydi.
 */
import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const email = process.env.EMAIL?.trim().toLowerCase();
const password = process.env.NEW_PASSWORD;

if (!email || !password) {
  console.error('EMAIL va NEW_PASSWORD kerak. Masalan: EMAIL=nashriyot@gmail.com NEW_PASSWORD="<kamida-12-belgi>" node scripts/set-password.mjs');
  process.exit(1);
}
if (password.length < 12) {
  console.error('Parol kamida 12 ta belgidxan iborat bo‘lishi kerak.');
  process.exit(1);
}

const client = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

try {
  await client.connect();
  const hash = await bcrypt.hash(password, 12);
  const result = await client.query(
    'UPDATE users SET password_hash = $2, updated_at = now() WHERE email = $1 RETURNING role',
    [email, hash],
  );
  if (result.rowCount === 0) {
    console.error(`"${email}" email bilan foydalanuvchi topilmadi.`);
    process.exitCode = 1;
  } else {
    console.log(`Parol almashtirildi (${email}, rol: ${result.rows[0].role}).`);
  }
} finally {
  await client.end();
}
