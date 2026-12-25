/**
 * Xodim hisoblari uchun yangi tasodifiy parol o'rnatadi va ro'yxatni CSV (Excel'da ochiladi) qilib chiqaradi.
 *
 *   node scripts/reset-role-passwords.mjs [--roles manager,accountant] [--emails a@x.uz,b@x.uz] [--include-tablet] [--apply]
 *
 * Standart rejim — quruq sinov: kimlar o'zgarishi ko'rsatiladi, hech narsa yozilmaydi, parollar chiqarilmaydi.
 * --apply: parollarni almashtiradi va CSV'ni STDOUT'ga yozadi (COMMIT'dan oldin). Faylga yo'naltiring:
 *   (umask 077; docker compose -f docker-compose.prod.yml --env-file .env.production exec -T server \
 *     node scripts/reset-role-passwords.mjs --apply > /root/parollar.csv)
 * Fayl yaratilmasa (yo'naltirish xatosi) — hech narsa saqlanmaydi, qayta ishga tushiring.
 *
 * Standart tanlov: faol hisoblar, student/teacher/tablet rollaridan tashqari (o'quvchi va ustozlarga tegilmaydi;
 * imtihon plansheti parolini almashtirish ishlayotgan planshetni uzadi — kerak bo'lsa --include-tablet).
 * `@test.local` (e2e) hisoblari o'tkazib yuboriladi. Parol almashganda eski tokenlar bekor bo'ladi (password_changed_at).
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const apply = args.includes('--apply');
const includeTablet = args.includes('--include-tablet');
const roles = flag('roles')?.split(',').map((r) => r.trim()).filter(Boolean);
const emails = flag('emails')?.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

const SKIP_ROLES = ['student', 'teacher', ...(includeTablet ? [] : ['tablet'])];
const password = () => `${randomBytes(6).toString('hex')}-${randomBytes(3).toString('hex').toUpperCase()}!`;
const csv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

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
  const params = [SKIP_ROLES];
  let where = `is_active AND NOT (role = ANY($1)) AND email NOT LIKE '%@test.local'`;
  if (roles?.length) {
    params.push(roles);
    where += ` AND role = ANY($${params.length})`;
  }
  if (emails?.length) {
    params.push(emails);
    where += ` AND lower(email) = ANY($${params.length})`;
  }
  const users = (
    await client.query(
      `SELECT u.id, u.full_name, u.email, u.role, f.name AS filial
         FROM users u LEFT JOIN filials f ON f.id = u.filial_id
        WHERE ${where.replace(/\b(is_active|role|email)\b/g, 'u.$1')}
        ORDER BY u.role, f.name NULLS FIRST, u.email`,
      params,
    )
  ).rows;

  await client.query('BEGIN');
  const rows = [];
  for (const u of users) {
    const plain = password();
    if (apply) {
      const hash = await bcrypt.hash(plain, 12);
      await client.query('UPDATE users SET password_hash = $2, password_changed_at = NOW(), updated_at = NOW() WHERE id = $1', [u.id, hash]);
    }
    rows.push({ ...u, plain });
  }

  if (apply && rows.length) {
    console.log('\uFEFF' + ['Rol', 'Filial', 'Ism', 'Login (email)', 'Yangi parol'].map(csv).join(','));
    for (const r of rows) console.log([r.role, r.filial ?? 'Markaziy', r.full_name, r.email, r.plain].map(csv).join(','));
  }
  await client.query(apply ? 'COMMIT' : 'ROLLBACK');

  const note = apply ? 'YANGILANDI' : 'QURUQ SINOV (yozilmadi)';
  console.error(`${note}: ${rows.length} ta hisob. Chetda qoldi: ${SKIP_ROLES.join(', ')}, @test.local.`);
  const byRole = {};
  for (const r of rows) byRole[r.role] = (byRole[r.role] ?? 0) + 1;
  console.error(Object.entries(byRole).map(([k, v]) => `  ${k.padEnd(18)} ${v}`).join('\n'));
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
