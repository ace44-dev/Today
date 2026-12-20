/**
 * Markaz kurslari (reklama plakatidan). O'quvchi anketasida kurslar tanlanadi;
 * imtihon fanlari (`subjects`) kurslardan avtomatik hisoblanadi, chunki
 * imtihon savol banki fan nomi bo'yicha ishlaydi.
 *
 * Klientdagi `client/src/qabul/courses.ts` bilan bir xil nomlar bo'lishi shart.
 */
export type CourseDef = { name: string; subjects: string[]; skills?: boolean };

const ENGLISH = 'Ingliz tili';
const IELTS = 'IELTS';

/**
 * General English / IELTS / CEFR bo'limi. Darajalar (Beginner, Elementary...) anketada tanlanmaydi:
 * o'quvchi daraja testidan o'tgach darajasiga mos guruhga qo'yiladi, shuning uchun bitta "General English".
 */
export const GENERAL_ENGLISH = 'General English';
const ENGLISH_COURSES: CourseDef[] = [
  { name: GENERAL_ENGLISH, subjects: [ENGLISH] },
  { name: 'IELTS', subjects: [IELTS] },
  { name: 'CEFR', subjects: [ENGLISH] },
  { name: 'Speaking (for businessmen)', subjects: [ENGLISH] },
];

/** Maktab fanlari. Kurs turi (oddiy yoki milliy sertifikat) anketada tanlanmaydi, guruhga qo'yishda hal bo'ladi. */
export const SCHOOL_COURSE_SUBJECTS: Array<{ label: string; examSubject: string }> = [
  { label: 'Ona tili va adabiyot', examSubject: 'Ona tili va adabiyoti' },
  { label: 'Matematika', examSubject: 'Matematika' },
  { label: 'Biologiya', examSubject: 'Biologiya' },
  { label: 'Kimyo', examSubject: 'Kimyo' },
  { label: 'Tarix', examSubject: 'Tarix' },
  { label: 'Huquq', examSubject: 'Huquq' },
  { label: 'Rus tili', examSubject: 'Rus tili va adabiyoti' },
];
const SCHOOL_COURSES: CourseDef[] = SCHOOL_COURSE_SUBJECTS.map((subject) => ({ name: subject.label, subjects: [subject.examSubject] }));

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
export function examSubjectsOf(courses: string[], catalog: CourseDef[] = COURSES): string[] {
  const chosen = new Set(courses);
  const subjects: string[] = [];
  for (const course of catalog) {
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

export function examKindOf(courses: string[], catalog?: CourseDef[]): ExamKind {
  if (catalog) {
    const skills = new Set(catalog.filter((course) => course.skills).map((course) => course.name));
    return courses.some((name) => skills.has(name)) ? 'skills' : 'standard';
  }
  return courses.some((name) => (SKILL_EXAM_COURSES as readonly string[]).includes(name)) ? 'skills' : 'standard';
}
