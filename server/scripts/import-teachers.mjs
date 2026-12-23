/**
 * O'qituvchilarni ro'yxatdan filialga ommaviy qo'shadi.
 *
 *   node scripts/import-teachers.mjs <royxat.txt> --filial Urganch [--domain teacher.today.uz] [--out natija.local.md] [--apply]
 *
 * Ro'yxat: har qatorda "Ism Familiya | Fan" (bo'sh qatorlar va # bilan boshlanganlar o'tkaziladi).
 * Standart rejim — quruq sinov (hech narsa yozilmaydi). Yozish uchun --apply.
 * Login: ism.familiya@<domain> (lotin, kichik harf). Parol: har biriga tasodifiy, faqat --out fayliga yoziladi
 * (ekranga chiqarilmaydi). Natija faylini xavfsiz saqlang va tarqatgach o'chiring; docs/*.local.md Git'ga tushmaydi.
 * Mavjud email (yoki ism) o'tkazib yuboriladi: skript qayta ishga tushirilsa ham ikkilamchi yaratmaydi.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const file = args.find((a) => !a.startsWith('--') && a !== flag('filial') && a !== flag('domain') && a !== flag('out'));
const filialName = flag('filial');
const domain = (flag('domain') || 'teacher.today.local').toLowerCase();
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = resolve(flag('out') || resolve(repoRoot, 'docs/teachers-credentials.local.md'));
const apply = args.includes('--apply');

if (!file || !filialName) {
  console.error('Foydalanish: node scripts/import-teachers.mjs <royxat.txt> --filial <Nomi> [--domain d] [--out f] [--apply]');
  process.exit(1);
}

/** Maxsus belgilarni oddiy lotin yozuviga keltiradi (ism ko'rinishi uchun). */
function cleanName(raw) {
  return raw
    .replace(/[Şş]/g, (c) => (c === 'Ş' ? 'Sh' : 'sh'))
    .replace(/[Çç]/g, (c) => (c === 'Ç' ? 'Ch' : 'ch'))
    .replace(/[Öö]/g, (c) => (c === 'Ö' ? "O'" : "o'"))
    .replace(/[Ōō]/g, (c) => (c === 'Ō' ? "O'" : "o'"))
    .replace(/\s+/g, ' ')
    .trim();
}
const slug = (name) =>
  name
    .toLowerCase()
    .replace(/[ʻʼ'`’]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.|\.$/g, '');
const password = () => `${randomBytes(6).toString('hex')}-${randomBytes(3).toString('hex').toUpperCase()}!`;

const rows = readFileSync(file, 'utf8')
  .split(/\r?\n/)
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'))
  .map((l) => {
    const [name, subject] = l.split('|').map((s) => s?.trim());
    return { fullName: cleanName(name), subject: subject ? cleanName(subject) : null };
  });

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
  const filial = (await client.query('SELECT id, name FROM filials WHERE lower(name) = lower($1) AND is_active', [filialName])).rows[0];
  if (!filial) throw new Error(`Filial topilmadi yoki faol emas: ${filialName}`);

  const created = [];
  const skipped = [];
  await client.query('BEGIN');
  for (const row of rows) {
    const email = `${slug(row.fullName)}@${domain}`;
    const exists = (
      await client.query(`SELECT id FROM users WHERE email = $1 OR (role = 'teacher' AND lower(full_name) = lower($2) AND filial_id = $3)`, [
        email,
        row.fullName,
        filial.id,
      ])
    ).rows[0];
    if (exists) {
      skipped.push({ ...row, email, reason: 'mavjud' });
      continue;
    }
    const plain = password();
    if (apply) {
      const hash = await bcrypt.hash(plain, 12);
      const user = (
        await client.query(
          `INSERT INTO users (full_name, email, password_hash, role, subject, filial_id, password_changed_at, created_at, updated_at)
           VALUES ($1, $2, $3, 'teacher', $4, $5, NOW(), NOW(), NOW()) RETURNING id`,
          [row.fullName, email, hash, row.subject, filial.id],
        )
      ).rows[0];
      await client.query(`INSERT INTO teachers (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`, [user.id]);
    }
    created.push({ ...row, email, plain });
  }

  // Parollar fayli COMMIT'dan OLDIN yoziladi: fayl yozilmasa tranzaksiya orqaga qaytadi va parollar yo'qolmaydi.
  if (apply && created.length) {
    const lines = ["# O'qituvchilar kirish ma'lumotlari (maxfiy, tarqatgach o'chiring)", '', '| Ism | Fan | Login | Parol |', '|---|---|---|---|'];
    for (const c of created) lines.push(`| ${c.fullName} | ${c.subject ?? ''} | ${c.email} | ${c.plain} |`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, lines.join('\n') + '\n', { mode: 0o600 });
  }
  await client.query(apply ? 'COMMIT' : 'ROLLBACK');

  console.log(`${apply ? 'YOZILDI' : 'QURUQ SINOV (yozilmadi)'} — filial: ${filial.name}`);
  console.table(created.map(({ fullName, subject, email }) => ({ fullName, subject, email })));
  if (skipped.length) console.log(`O'tkazib yuborildi (${skipped.length}):`, skipped.map((s) => s.fullName).join(', '));
  if (apply && created.length) console.log(`Parollar yozildi: ${out}`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
