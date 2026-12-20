import { isAudioUrl } from './audio-assign.js';

/** Papkadan yuklashda fayl roli: savollar yoki javoblar kaliti (alohida faylda bo'lsa). */
export type FileRole = 'questions' | 'key';

const KEY_NAME = /(^|[^a-z])(javob(lar)?|answers?|answer[-_ ]?key|key|kalit|cevap(lar)?|antwort(en)?|l[oö]sung(en)?|ответ(ы)?|otvety)([^a-z]|$)/i;

const parseList = (raw: unknown): unknown[] => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try { const parsed: unknown = JSON.parse(raw); return Array.isArray(parsed) ? parsed : []; } catch { return []; }
};

/** Formdan kelgan `roles` ni fayllar soniga moslaydi; berilmagan yoki yaroqsiz qiymat fayl nomidan aniqlanadi. */
export function resolveRoles(raw: unknown, names: string[]): FileRole[] {
  const list = parseList(raw);
  return names.map((name, index) => {
    const given = list[index];
    if (given === 'questions' || given === 'key') return given;
    return KEY_NAME.test(name) ? 'key' : 'questions';
  });
}

/** Har fayl uchun alohida audio (`audioMap`): faqat o'zimiz yuklagan audio yo'llari qabul qilinadi. */
export function parseAudioMap(raw: unknown, count: number): Array<string | null> {
  const list = parseList(raw);
  return Array.from({ length: count }, (_, index) => {
    const url = list[index];
    return typeof url === 'string' && isAudioUrl(url.trim()) ? url.trim() : null;
  });
}
