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
  /** IELTS/CEFR qabul varag'i: Listening, Reading, Writing (Speaking imtihonchi bilan og'zaki). */
  'entrance',
] as const;

export type PaperFormat = (typeof PAPER_FORMATS)[number];

export const isPaperFormat = (value: unknown): value is PaperFormat =>
  typeof value === 'string' && (PAPER_FORMATS as readonly string[]).includes(value);

const SCHOOL_SUBJECTS = ['Matematika', 'Kimyo', 'Biologiya', 'Tarix', 'Huquq'] as const;
const HUMANITIES_SUBJECTS = ['Ona tili va adabiyoti', 'Rus tili va adabiyoti'] as const;

/** Har format qaysi fanlar uchun: klientdagi `paperTemplates.ts` dagi `subjects` bilan bir xil. */
export const FORMAT_SUBJECTS: Record<PaperFormat, readonly string[]> = {
  'school-test': SCHOOL_SUBJECTS,
  humanities: HUMANITIES_SUBJECTS,
  'national-certificate': [...SCHOOL_SUBJECTS, ...HUMANITIES_SUBJECTS],
  'cefr-ielts': ['Ingliz tili', 'IELTS'],
  'sat-english': ['Ingliz tili'],
  'sat-math': ['Matematika'],
  entrance: ['Ingliz tili', 'IELTS'],
};

export const formatAllowsSubject = (format: PaperFormat, subject: string) => FORMAT_SUBJECTS[format].includes(subject);
