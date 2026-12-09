/** Kirish maydoniga yozilgan matn nima ekanini aniqlaydi: email, telefon raqam yoki o'quvchi kodi. */
export type IdentityKind = 'empty' | 'email' | 'phone' | 'code';

/** Telefon: +998 90 123-45-67, (90) 123 45 67 kabi shakllar — faqat raqam va ajratuvchilar, 9–13 raqam. */
const PHONE_SHAPE = /^\+?[\d\s()-]+$/;

export function classifyIdentity(raw: string): IdentityKind {
  const value = raw.trim();
  if (!value) return 'empty';
  if (value.includes('@')) return 'email';
  const digits = value.replace(/\D/g, '');
  if (PHONE_SHAPE.test(value) && digits.length >= 9 && digits.length <= 13) return 'phone';
  return 'code';
}
