import { randomInt } from 'node:crypto';

const LOWER = 'abcdefghjkmnpqrstuvwxyz';
const UPPER = 'ABCDEFGHJKMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALL = LOWER + UPPER + DIGITS;

const pick = (set: string) => set[randomInt(set.length)];

const RANDOM_DIGITS = '23456789';

/** "Azizbek Davlatyorov" → "Azizbek". Diakritik belgilar (ö, ğ, ş, ç) va tutuq belgisi tashlanadi; faqat lotin harflar qoladi. */
function nameStem(fullName: string): string {
  const first = fullName.trim().split(/\s+/)[0] ?? '';
  const letters = first.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 10).toLowerCase();
  return letters.length >= 3 ? letters : 'today';
}

/**
 * Yodlash oson parol: ism + tasodifiy raqamlar, masalan `Azizbek4829`. Kamida 8 belgi (ism qisqa bo'lsa, raqam ko'proq).
 * Ism odatda taxmin qilinadi, shuning uchun parol vaqtinchalik: foydalanuvchi o'zgartiradi yoki bir martalik beriladi.
 */
export function generateNamedPassword(fullName: string, minLength = 8): string {
  const stem = nameStem(fullName);
  const digits = Math.max(4, minLength - stem.length);
  let suffix = '';
  for (let i = 0; i < digits; i += 1) suffix += pick(RANDOM_DIGITS);
  return `${stem[0].toUpperCase()}${stem.slice(1)}${suffix}`;
}

/** Xodimga beriladigan vaqtinchalik parol: o'xshash belgilarsiz (0/O, 1/l/I), kamida bittadan kichik, katta harf va raqam. */
export function generatePassword(length = 12): string {
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < length) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
