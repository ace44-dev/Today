
import 'dotenv/config';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const { Client } = pg;

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_FULL_NAME?.trim();

if (!email || !password || !fullName) {
  throw new Error('ADMIN_EMAIL, ADMIN_PASSWORD va ADMIN_FULL_NAME talab qilinadi.');
}

if (password.length < 12) {
  throw new Error('Admin paroli kamida 12 ta belgidan iborat bo‘lishi kerak.');
}

const client = new Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
  ssl:
    process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: false }
      : undefined,
});

async function createAdmin() {
  try {
    await client.connect();

    const existing = await client.query(
      'SELECT id, role FROM users WHERE email = $1',
      [email],
    );

    if (existing.rows.length > 0) {
      throw new Error(
        `Bu email bazada mavjud. Mavjud role: ${existing.rows[0].role}`,
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const result = await client.query(
      `INSERT INTO users
        (full_name, email, phone, password_hash, role, created_at, updated_at)
       VALUES ($1, $2, NULL, $3, 'admin', NOW(), NOW())
       RETURNING id, full_name, email, role`,
      [fullName, email, passwordHash],
    );

    console.log('Admin muvaffaqiyatli yaratildi:');
    console.table(result.rows);
  } finally {
    await client.end();
  }
}

createAdmin().catch((error) => {
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
});
