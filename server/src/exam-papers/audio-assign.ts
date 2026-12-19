/** PDF import: yuklangan audio fayllarni Listening bo'limlariga biriktiradi. */
const AUDIO_URL = /^\/uploads\/[\w-]+\.(mp3|m4a|ogg|wav)$/;
const MAX_AUDIO = 8;

/** Faqat o'zimiz yuklagan audio yo'li ekanini tekshiradi. */
export const isAudioUrl = (url: string) => AUDIO_URL.test(url);

/** Formdan kelgan `audioUrls` (JSON massiv yoki vergul bilan) dan faqat o'zimiz yuklagan audio yo'llarini oladi. */
export function parseAudioUrls(raw: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string' && raw.trim()) {
    try { const parsed: unknown = JSON.parse(raw); list = Array.isArray(parsed) ? parsed : [raw]; }
    catch { list = raw.split(','); }
  }
  return [...new Set(list.map((item) => (typeof item === 'string' ? item.trim() : '')).filter((url) => AUDIO_URL.test(url)))].slice(0, MAX_AUDIO);
}

/**
 * Bitta audio bo'lsa hamma Listening bo'limiga qo'yiladi (IELTS: butun audio bitta fayl).
 * Bir nechta bo'lsa, tartib bo'yicha: 1-fayl 1-Listening bo'limiga, 2-fayl 2-siga va hokazo.
 * Audiosi bor bo'lim o'zgarmaydi.
 */
export function assignAudio<T extends { skill?: string; audioUrl?: string | null }>(sections: T[], urls: string[]): T[] {
  if (urls.length === 0) return sections;
  let n = 0;
  return sections.map((section) => {
    if (section.skill !== 'listening' || section.audioUrl) return section;
    const url = urls.length === 1 ? urls[0] : urls[n];
    n += 1;
    return url ? { ...section, audioUrl: url } : section;
  });
}
