// .env.production yaratadi: .env.production.example dan nusxa olib, maxfiy qiymatlarni tasodifiy to'ldiradi.
// Ishlatish (TOZA qurilmada, serverning o'zida):  node scripts/gen-env.mjs
// Mavjud faylni hech qachon ustiga yozmaydi. Qiymatlarni ekranga chiqarmaydi.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(root, '.env.production');
if (existsSync(target)) {
  console.error('.env.production allaqachon bor: ustiga yozilmadi.');
  process.exit(1);
}

const hex = (bytes) => randomBytes(bytes).toString('hex');
// 12+ belgi, harf/raqam/belgi aralash
const password = () => `${hex(9)}-${hex(3).toUpperCase()}!`;

const generated = {
  DB_PASSWORD: hex(24),
  JWT_SECRET: hex(48),
  PUBLISHER_PASSWORD: password(),
  EXAMINER_PASSWORD: password(),
};

let text = readFileSync(join(root, '.env.production.example'), 'utf8');
for (const [key, value] of Object.entries(generated)) {
  text = text.replace(new RegExp(`^${key}=.*$`, 'm'), `${key}=${value}`);
}
writeFileSync(target, text, { mode: 0o600 });

console.log('.env.production yaratildi. Tasodifiy to\'ldirildi:', Object.keys(generated).join(', '));
console.log("Endi qo'lda to'ldiring: CORS_ORIGIN, PUBLISHER_EMAIL, EXAMINER_EMAIL va kerakli API kalitlari.");
console.log('Parollarni faylning o\'zidan oling (ekranga chiqarilmaydi) va xavfsiz joyda saqlang.');
