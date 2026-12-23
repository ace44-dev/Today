/**
 * Har bir rol uchun bittadan boshlang'ich hisob yaratadi (login + tasodifiy parol).
 *
 *   node scripts/create-role-accounts.mjs --filial Urganch --domain today.uz [--roles manager,accountant] [--apply]
 *
 * Standart rejim — quruq sinov (hech narsa yozilmaydi, parollar chiqarilmaydi).
 * --apply: yozadi va kirish ma'lumotlarini STDOUT'ga chiqaradi (COMMIT'dan oldin). Uni faylga yo'naltiring:
 *   (umask 077; docker compose exec -T server node scripts/create-role-accounts.mjs ... --apply > /root/role-accounts.txt)
 * Fayl yaratilmasa (yo'naltirish xatosi) — hech narsa saqlanmaydi, qayta ishga tushiring.
 *
 * Login: filialli rollar `<rol>.<filial>@<domain>`, markaziy rollar `<rol>@<domain>`.
 * Mavjud email o'tkazib yuboriladi (qayta ishga tushirish xavfsiz). teacher/superadmin/publisher/examiner bu yerda yaratilmaydi.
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
const filialName = flag('filial');
const domain = (flag('domain') || '').toLowerCase();
const apply = args.includes('--apply');

/** role -> { central: filialsiz, label: to'liq ism, multi: user_filials orqali (yurist) } */
const ROLES = {
  manager: { label: 'Menejer' },
  accountant: { label: 'Moliyachi' },
  yurist: { label: 'Yurist', multi: true },
  support_teacher: { label: 'Yordamchi ustoz' },
  tablet: { label: 'Imtihon plansheti' },
  branch: { label: 'Kitob buyurtmachisi' },
  warehouse: { label: 'Ombor mudiri', central: true },
  author: { label: 'Savol muallifi', central: true },
};
const wanted = (flag('roles') ? flag('roles').split(',').map((r) => r.trim()) : Object.keys(ROLES)).filter(Boolean);

if (!filialName || !domain || wanted.some((r) => !ROLES[r])) {
  console.error(`Foydalanish: node scripts/create-role-accounts.mjs --filial <Nomi> --domain <domen> [--roles ${Object.keys(ROLES).join(',')}] [--apply]`);
  process.exit(1);
}

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 30);
const password = () => `${randomBytes(6).toString('hex')}-${randomBytes(3).toString('hex').toUpperCase()}!`;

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
  for (const role of wanted) {
    const meta = ROLES[role];
    const email = meta.central ? `${role}@${domain}` : `${role}.${slug(filial.name)}@${domain}`;
    if ((await client.query('SELECT 1 FROM users WHERE email = $1', [email])).rows[0]) {
      skipped.push(email);
      continue;
    }
    const plain = password();
    const fullName = meta.central ? meta.label : `${meta.label} (${filial.name})`;
    if (apply) {
      const hash = await bcrypt.hash(plain, 12);
      const user = (
        await client.query(
          `INSERT INTO users (full_name, email, password_hash, role, filial_id, branch_name, password_changed_at, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW(), NOW()) RETURNING id`,
          [fullName, email, hash, role, meta.central || meta.multi ? null : filial.id, role === 'branch' ? `${filial.name} filiali` : null],
        )
      ).rows[0];
      if (meta.multi) await client.query('INSERT INTO user_filials (user_id, filial_id) VALUES ($1, $2)', [user.id, filial.id]);
    }
    created.push({ role, fullName, email, plain });
  }

  if (apply && created.length) {
    console.log("# Rol hisoblari (MAXFIY: xavfsiz joyga ko'chirib, bu faylni o'chiring)");
    for (const c of created) console.log(`${c.role}\t${c.email}\t${c.plain}`);
  }
  await client.query(apply ? 'COMMIT' : 'ROLLBACK');

  const note = apply ? 'YOZILDI' : 'QURUQ SINOV (yozilmadi)';
  console.error(`${note} — filial: ${filial.name}. Yaratiladi/yaratildi: ${created.length}, o'tkazib yuborildi: ${skipped.length}`);
  console.error(created.map((c) => `  ${c.role.padEnd(16)} ${c.email}`).join('\n'));
  if (skipped.length) console.error(`  mavjud: ${skipped.join(', ')}`);
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined);
  console.error('Xatolik:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
