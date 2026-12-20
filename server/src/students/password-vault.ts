import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * O'quvchi parolini menejer ko'ra olishi uchun qaytariladigan shifrlash (AES-256-GCM).
 * Kalit server sirli kalitidan (JWT_SECRET) alohida yorliq bilan olinadi, shuning uchun bazaning o'zi oqib ketsa,
 * parollar ochilmaydi. Kirishning o'zi esa baribir bcrypt xesh orqali tekshiriladi.
 */
const LABEL = 'today-student-password-v1';

function key(secret: string): Buffer {
  return Buffer.from(hkdfSync('sha256', secret, '', LABEL, 32));
}

function secretOrThrow(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET sozlanmagan.');
  return secret;
}

/** `iv.tag.shifrlangan` (base64url). */
export function encryptPassword(plain: string, secret = secretOrThrow()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.');
}

/** Buzilgan yoki boshqa kalit bilan shifrlangan qiymatda `null` qaytaradi (xato otmaydi). */
export function decryptPassword(stored: string | null | undefined, secret = secretOrThrow()): string | null {
  if (!stored) return null;
  const [iv, tag, body] = stored.split('.').map((part) => Buffer.from(part ?? '', 'base64url'));
  if (!iv?.length || !tag?.length || !body?.length) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(secret), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
