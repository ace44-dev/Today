/**
 * Imtihon varaqlari fanlarining yagona ro'yxati. Nomlar `students/courses.ts` dagi
 * imtihon fanlari bilan bir xil bo'lishi shart (spec shuni tekshiradi) va
 * klientdagi `author/paperTemplates.ts` bilan mos.
 */
export const EXAM_SUBJECTS = [
  'Ingliz tili',
  'IELTS',
  'Matematika',
  'Fizika',
  'Kimyo',
  'Biologiya',
  'Tarix',
  'Huquq',
  'Ona tili va adabiyoti',
  'Rus tili va adabiyoti',
  'Turk tili',
] as const;

/** Harf registri va ortiqcha bo'shliqdan qat'i nazar ro'yxatdagi nomni qaytaradi, topilmasa matnni o'zini. */
export function canonicalSubject(value: string): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  const found = EXAM_SUBJECTS.find((subject) => subject.toLowerCase() === clean.toLowerCase());
  return found ?? clean;
}
