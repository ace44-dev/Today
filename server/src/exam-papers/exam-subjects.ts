/**
 * Imtihon fanlari bazada (`exam_subjects`) saqlanadi va dinamik: superadmin / savol tuzuvchi yangi fan qo'sha oladi.
 * Bu faylda fan turi (`kind`) va unga mos varaq formatlari qoidasi turadi (server va klient bir xil qoidani ishlatadi).
 */
/** `any`: yangi qo'shilgan fan: hamma umumiy formatlar ochiq, tur so'ralmaydi. */
export const SUBJECT_KINDS = ['school', 'humanities', 'language', 'any'] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];

export const isSubjectKind = (value: unknown): value is SubjectKind =>
  typeof value === 'string' && (SUBJECT_KINDS as readonly string[]).includes(value);

/** Fan nomining ichki ko'rinishi: ortiqcha bo'shliqlarsiz. */
export const cleanSubjectName = (value: string): string => value.replace(/\s+/g, ' ').trim();

/**
 * Fan qaysi varaq formatlarida o'tadi. Tur bo'yicha asosiy formatlar, nomga xos qo'shimchalar
 * (SAT Math faqat Matematikada, SAT English faqat Ingliz tilida).
 */
export function formatsForSubject(name: string, kind: SubjectKind): string[] {
  if (kind === 'school') return ['school-test', 'national-certificate', ...(name === 'Matematika' ? ['sat-math'] : [])];
  if (kind === 'humanities') return ['humanities', 'national-certificate'];
  if (kind === 'any') return ['school-test', 'humanities', 'cefr-ielts', 'entrance', 'national-certificate'];
  return ['cefr-ielts', 'entrance', ...(name === 'Ingliz tili' ? ['sat-english'] : [])];
}

/** "Koreys tili" → "koreys-tili". Diakritik belgilar (ö, ğ, ş, ç) tashlanadi, faqat lotin harf va raqam qoladi. */
export function subjectSlug(name: string): string {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug.slice(0, 80) || 'fan';
}
