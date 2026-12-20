import { formatsForSubject, type SubjectKind } from './exam-subjects.js';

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

/** Format shu fan turida o'tadimi (fan turi bazadan olinadi, qoida `exam-subjects.ts` da). */
export const formatAllowsSubject = (format: PaperFormat, subject: { name: string; kind: SubjectKind }) =>
  formatsForSubject(subject.name, subject.kind).includes(format);
