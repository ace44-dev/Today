import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

// Foydalanish: node scripts/create-user.mjs <role> <email> <parol> "<To'liq ism>"
const [role, emailRaw, password, fullName] = process.argv.slice(2);
const ROLES = ['manager', 'examiner', 'publisher', 'author', 'warehouse', 'branch', 'tablet', 'yurist'];
const email = emailRaw?.trim().toLowerCase();

if (!ROLES.includes(role) || !email || !password || !fullName) {
  throw new Error(`Foydalanish: create-user.mjs <${ROLES.join('|')}> <email> <parol> "<ism>"`);
}
if (password.length < 12) throw new Error('Parol kamida 12 ta belgidan iborat bo‘lishi kerak.');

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
  const existing = await client.query('SELECT role FROM users WHERE email = $1', [email]);
  if (existing.rows.length > 0) throw new Error(`Bu email bazada bor (role: ${existing.rows[0].role}).`);
  const hash = await bcrypt.hash(password, 12);
  const result = await client.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, created_at, updated_at)
     VALUES ($1, $2, NULL, $3, $4, NOW(), NOW()) RETURNING id, full_name, email, role`,
    [fullName, email, hash, role],
  );
  console.table(result.rows);
} catch (error) {
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
