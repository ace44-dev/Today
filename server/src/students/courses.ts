/**
 * Markaz kurslari (reklama plakatidan). O'quvchi anketasida kurslar tanlanadi;
 * imtihon fanlari (`subjects`) kurslardan avtomatik hisoblanadi, chunki
 * imtihon savol banki fan nomi bo'yicha ishlaydi.
 *
 * Klientdagi `client/src/qabul/courses.ts` bilan bir xil nomlar bo'lishi shart.
 */
export type CourseDef = { name: string; subjects: string[] };

const ENGLISH = 'Ingliz tili';
const IELTS = 'IELTS';

/** General English / IELTS / CEFR bo'limi. */
const ENGLISH_COURSES: CourseDef[] = [
  { name: 'Grammar (foundation)', subjects: [ENGLISH] },
  { name: 'Beginner', subjects: [ENGLISH] },
  { name: 'Elementary', subjects: [ENGLISH] },
  { name: 'Pre-intermediate', subjects: [ENGLISH] },
  { name: 'Grammar Lab (B1-B2)', subjects: [ENGLISH] },
  { name: 'Pre CEFR/IELTS', subjects: [ENGLISH] },
  { name: 'IELTS', subjects: [IELTS] },
  { name: 'CEFR', subjects: [ENGLISH] },
  { name: 'Speaking (for businessmen)', subjects: [ENGLISH] },
];

/** Maktab fanlari: har fan uchun "Oddiy kurs" yoki "Milliy sertifikat". */
export const SCHOOL_COURSE_SUBJECTS: Array<{ label: string; examSubject: string }> = [
  { label: 'Ona tili va adabiyot', examSubject: 'Ona tili va adabiyoti' },
  { label: 'Matematika', examSubject: 'Matematika' },
  { label: 'Biologiya', examSubject: 'Biologiya' },
  { label: 'Kimyo', examSubject: 'Kimyo' },
  { label: 'Tarix', examSubject: 'Tarix' },
  { label: 'Huquq', examSubject: 'Huquq' },
  { label: 'Rus tili', examSubject: 'Rus tili va adabiyoti' },
];
export const SCHOOL_COURSE_TYPES = ['Oddiy kurs', 'Milliy sertifikat'] as const;

const SCHOOL_COURSES: CourseDef[] = SCHOOL_COURSE_SUBJECTS.flatMap((subject) =>
  SCHOOL_COURSE_TYPES.map((type) => ({ name: `${subject.label} — ${type}`, subjects: [subject.examSubject] })),
);

export const COURSES: CourseDef[] = [
  ...ENGLISH_COURSES,
  { name: 'SAT English', subjects: [ENGLISH] },
  { name: 'SAT Math', subjects: ['Matematika'] },
  { name: 'Turk tili', subjects: ['Turk tili'] },
  { name: 'Koreys tili', subjects: [] },
  { name: 'Nemis tili', subjects: [] },
  { name: 'Rus tili (razgovor)', subjects: [] },
  ...SCHOOL_COURSES,
  { name: 'Kids: Ingliz tili', subjects: [] },
  { name: 'Kids: Matematika', subjects: [] },
  { name: 'Kids: Rus tili', subjects: [] },
  { name: 'Kids: Koreys tili', subjects: [] },
  { name: 'Prezident maktabi: Matematika (PM)', subjects: ['Matematika'] },
];

export const COURSE_NAMES = COURSES.map((course) => course.name);

/** Tanlangan kurslardan imtihon fanlari (takrorsiz, katalog tartibida). */
export function examSubjectsOf(courses: string[]): string[] {
  const chosen = new Set(courses);
  const subjects: string[] = [];
  for (const course of COURSES) {
    if (!chosen.has(course.name)) continue;
    for (const subject of course.subjects) if (!subjects.includes(subject)) subjects.push(subject);
  }
  return subjects;
}

/**
 * Imtihon turi tanlangan kurslardan avtomatik aniqlanadi (imtihonchi tanlamaydi):
 * CEFR yoki IELTS kursi — skill testi (listening, reading, writing), boshqa kurslar — oddiy test
 * (3 bosqich × 15 savol, savol banki fan bo'yicha).
 */
export type ExamKind = 'skills' | 'standard';
export const SKILL_EXAM_COURSES = ['CEFR', 'IELTS'] as const;

export function examKindOf(courses: string[]): ExamKind {
  return courses.some((name) => (SKILL_EXAM_COURSES as readonly string[]).includes(name)) ? 'skills' : 'standard';
}
