/**
 * Fayl yoki papka nomidan imtihon bo'limini (skill) aniqlaydi: "IELTS Listening 1.pdf" → listening.
 * Aniqlab bo'lmasa `null` (muallif qo'lda tanlaydi).
 */
export type PartSkill = 'general' | 'listening' | 'reading' | 'writing' | 'speaking';

const PATTERNS: Array<[PartSkill, RegExp]> = [
  ['listening', /listening|eshitish|tinglash|audio/i],
  ['reading', /reading|[oö]['‘’`ʻ]?qish|matn/i],
  ['writing', /writing|yozma|yozish|essay|insho/i],
  ['speaking', /speaking|gapirish|[oö]['‘’`ʻ]?g['‘’`ʻ]?zaki|ogzaki|suhbat/i],
];

export function skillFromName(name: string): PartSkill | null {
  for (const [skill, pattern] of PATTERNS) if (pattern.test(name)) return skill;
  return null;
}

const SKILLS: readonly string[] = ['general', 'listening', 'reading', 'writing', 'speaking'];

/** Formdan kelgan `skills` (JSON massiv) ni fayllar soniga moslab tozalaydi; yaroqsiz yoki bo'sh qiymat nomdan aniqlanadi. */
export function resolveSkills(raw: unknown, filenames: string[]): PartSkill[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === 'string' && raw.trim()) {
    try { const parsed: unknown = JSON.parse(raw); list = Array.isArray(parsed) ? parsed : raw.split(','); }
    catch { list = raw.split(','); }
  }
  return filenames.map((name, index) => {
    const given = typeof list[index] === 'string' ? (list[index] as string).trim() : '';
    return (SKILLS.includes(given) ? given : skillFromName(name) ?? 'general') as PartSkill;
  });
}
