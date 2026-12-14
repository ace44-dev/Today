/**
 * Varaq formatlari (muallif paneli shablonlari). Klientdagi `author/paperTemplates.ts`
 * dagi shablon id lari bilan bir xil. Varaq qaysi sahifada ko'rinishini shu belgilaydi.
 */
export const PAPER_FORMATS = [
  'school-test',
  'humanities',
  'national-certificate',
  'cefr-ielts',
  'sat-english',
  'sat-math',
] as const;

export type PaperFormat = (typeof PAPER_FORMATS)[number];

export const isPaperFormat = (value: unknown): value is PaperFormat =>
  typeof value === 'string' && (PAPER_FORMATS as readonly string[]).includes(value);
