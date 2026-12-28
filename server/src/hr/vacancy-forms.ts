/**
 * Saytdagi "Vakansiya" anketalari (Today Ta'lim so'rov anketalari asosida).
 * Nomzod avval lavozimni tanlaydi; o'qituvchi va support — Ustoz anketasi, qolganlar — Menejer anketasi.
 * Savollar shu yerda: sahifa ham, HR'dagi javoblar ham shu ro'yxatdan chiziladi.
 */

export type VacancyFormKind = 'teacher' | 'manager';
export type QuestionType = 'text' | 'textarea' | 'year' | 'phone' | 'yesno' | 'choice' | 'subjects' | 'filial';

export interface VacancyQuestion {
  key: string;
  label: string;
  type: QuestionType;
  options?: string[];
  placeholder?: string;
}
export interface VacancySection { title: string; questions: VacancyQuestion[] }

export const VACANCY_POSITIONS: { key: string; label: string; form: VacancyFormKind }[] = [
  { key: 'teacher', label: 'Ustoz (öqituvçi)', form: 'teacher' },
  { key: 'support', label: 'Support ustoz', form: 'teacher' },
  { key: 'manager', label: 'Menejer', form: 'manager' },
  { key: 'accountant', label: 'Moliyaçi', form: 'manager' },
  { key: 'sales', label: 'Sotuv menejeri', form: 'manager' },
  { key: 'other', label: 'Boşqa lavozim', form: 'manager' },
];

const personal = (withProfession: boolean): VacancySection => ({
  title: 'Şaxsiy ma’lumotlar',
  questions: [
    { key: 'fullName', label: 'Ismingiz va familiyangiz?', type: 'text', placeholder: 'Masalan: Karimova Hulkar' },
    { key: 'birthYear', label: 'Tuğilgan yilingiz?', type: 'year', placeholder: 'Masalan: 1998' },
    { key: 'address', label: 'Qayerdansiz? (Yaşaş manzilingiz)', type: 'text' },
    { key: 'married', label: 'Oilalimisiz?', type: 'yesno' },
    { key: 'phone', label: 'Telefon raqamingiz?', type: 'phone', placeholder: '90 123 45 67' },
    ...(withProfession ? [{ key: 'profession', label: 'Mutaxassisligingiz?', type: 'text' as const }] : []),
  ],
});

const qualities = (): VacancySection['questions'] => [
  { key: 'strengths', label: 'Özingizning 3 ta kuçli jihatingizni yozing.', type: 'textarea' },
  { key: 'toImprove', label: 'Özingizda rivojlantiriş kerak deb hisoblagan 2 ta jihatingiz?', type: 'textarea' },
];

export const VACANCY_FORMS: Record<VacancyFormKind, VacancySection[]> = {
  manager: [
    personal(true),
    {
      title: 'Iş tajribasi',
      questions: [
        { key: 'experience', label: 'Iş tajribangiz? (Masalan, 3 yil). Oxirgi iş joyingiz?', type: 'textarea' },
        { key: 'lastPosition', label: 'Oldingi iş joyingizda qanday lavozimda işlagansiz?', type: 'text' },
        { key: 'leaveReason', label: 'Oldingi iş joyingizdan ketiş sababingiz nima?', type: 'textarea' },
        { key: 'ledTeam', label: 'Ilgari jamoani boşqarganmisiz? Agar ha bölsa, neçta xodimni?', type: 'text' },
        { key: 'computer', label: 'Word, Excel va boşqa kompyuter dasturlaridan foydalaniş darajangiz qanday?', type: 'textarea' },
      ],
    },
    {
      title: 'Iş şaroitlari',
      questions: [
        { key: 'hours', label: '08:30 dan 18:30 gaça belgilangan iş vaqtida işlay olasizmi?', type: 'yesno' },
        { key: 'sixDays', label: 'Haftada 6 kun işlaş sizga töğri keladimi?', type: 'yesno' },
        { key: 'contract', label: 'Bir yillik mehnat şartnomasi asosida işlaşga rozimisiz?', type: 'yesno' },
        { key: 'salary', label: 'Qança oylik maoş bilan iş boşlaşni xohlaysiz?', type: 'text' },
        { key: 'languages', label: 'Qaysi tillarni bilasiz va sertifikatingiz bölsa, natijangiz qanday?', type: 'textarea' },
        { key: 'filial', label: 'Qaysi filialda işlaş siz uçun qulay?', type: 'filial' },
      ],
    },
    {
      title: 'Boşqaruv va işga yondaşuv',
      questions: [
        { key: 'lateTask', label: 'Rahbar tomonidan berilgan topşiriqni belgilangan muddatda bajara olmasligingizni sezsangiz, nima qilasiz?', type: 'textarea' },
        { key: 'multiTask', label: 'Bir vaqtning özida bir neçta muhim vazifa berilsa, işni qanday taşkil qilasiz?', type: 'textarea' },
        { key: 'processOrResult', label: 'Siz uçun qaysi biri muhimroq: jarayon yoki natija? Nima uçun?', type: 'textarea' },
        { key: 'bestResult', label: 'Oldingi iş joyingizda erişgan eng katta natijangiz qanday?', type: 'textarea' },
        { key: 'conflict', label: 'Jamoada ikki xodim örtasida kelişmovçilik yuzaga kelsa, qanday hal qilasiz?', type: 'textarea' },
      ],
    },
    {
      title: 'Şaxsiy fazilatlar va mas’uliyat',
      questions: [
        ...qualities(),
        { key: 'criticism', label: 'Tanqidni qanday qabul qilasiz?', type: 'textarea' },
        { key: 'independent', label: 'Sizga doimiy nazorat kerakmi yoki mustaqil işlay olasizmi?', type: 'textarea' },
        { key: 'mistake', label: 'Işda xatoga yöl qöysangiz, qanday yöl tutasiz?', type: 'textarea' },
        { key: 'whyYou', label: 'Nima uçun aynan sizni bu lavozimga işga olişimiz kerak?', type: 'textarea' },
      ],
    },
  ],
  teacher: [
    personal(false),
    {
      title: 'Ta’lim va iş tajribasi',
      questions: [
        { key: 'subjects', label: 'Qaysi fan (til)dan dars bera olasiz?', type: 'subjects' },
        { key: 'education', label: 'Qaysi OTMni tamomlagansiz (mutaxassisligingiz) yoki hozirda qayerda tahsil olyapsiz?', type: 'textarea' },
        { key: 'experience', label: 'Iş tajribangiz? (Masalan, 3 yil). Oxirgi iş joyingiz?', type: 'textarea' },
        { key: 'studentAges', label: 'Oldingi iş joyingizda qanday yoşdagi öquvçilarga dars bergansiz?', type: 'text' },
        { key: 'bestResult', label: 'Oldingi iş joyingizda erişgan eng katta yutuğingiz qanday?', type: 'textarea' },
        { key: 'certificates', label: 'Fan va til sertifikatingiz mavjudmi? (Darajasini yozing)', type: 'text' },
        { key: 'projector', label: 'Proyektor va elektron doskadan oldin foydalanganmisiz?', type: 'yesno' },
      ],
    },
    {
      title: 'Iş şaroitlari',
      questions: [
        { key: 'schedule', label: 'Belgilangan (kelişilgan) iş jadvali asosida işlay olasizmi?', type: 'yesno' },
        { key: 'workDays', label: 'Haftada 4 yoki 6 kun işlaş sizga töğri keladimi?', type: 'choice', options: ['4 kun', '6 kun', 'Ikkalasi ham'] },
        { key: 'contract', label: 'Bir yillik mehnat şartnomasi asosida işlaşga rozimisiz?', type: 'yesno' },
        { key: 'filial', label: 'Qaysi filialda işlaş siz uçun qulay?', type: 'filial' },
        { key: 'percent', label: '1 ta öquvçi uçun qança % olişni xohlaysiz?', type: 'text', placeholder: 'Masalan: 40 %' },
      ],
    },
    {
      title: 'Dars beriş va kasbiy yondaşuv',
      questions: [
        { key: 'passive', label: 'Darsga qiziqmaydigan yoki sust öqiydigan öquvçilar bilan qanday işlaysiz?', type: 'textarea' },
        { key: 'assess', label: 'Öquvçilarning bilimini qanday baholaysiz va natijalarini qanday nazorat qilasiz?', type: 'textarea' },
        { key: 'discipline', label: 'Öquvçi dars intizomini buzganda qanday yöl tutasiz?', type: 'textarea' },
        { key: 'parent', label: 'Agar ota-ona «Farzandimda heç qanday natija körmayapman» desa, qanday javob berasiz? Siz uçun öquvçining natijasi nima?', type: 'textarea' },
        { key: 'appearance', label: 'Öquvçining taşqi körinişi, holati yoki kiyiniş uslubi darsingiz sifatiga ta’sir qiladimi? Agar ta’sir qilsa, sababini tuşuntiring.', type: 'textarea' },
      ],
    },
    {
      title: 'Şaxsiy fazilatlar va mas’uliyat',
      questions: [
        ...qualities(),
        { key: 'criticism', label: 'Tanqid va tavsiyalarni qanday qabul qilasiz?', type: 'textarea' },
        { key: 'punctual', label: 'Darslarga tayyorgarlik köriş va belgilangan vaqtda kelişga qançalik mas’uliyat bilan yondaşasiz?', type: 'textarea' },
        { key: 'growth', label: 'Kasbiy rivojlaniş va yangi bilimlarni örganişga tayyormisiz?', type: 'textarea' },
        { key: 'whyYou', label: 'Nima uçun aynan sizni TODAY TA’LIM markaziga ustoz lavozimiga işga olişimiz kerak?', type: 'textarea' },
      ],
    },
  ],
};

/** HR'da ko'rinadigan va bazaga yoziladigan javob: savol matni bilan birga (keyin savol o'zgarsa ham eski javob tushunarli qoladi). */
export interface VacancyAnswer { section: string; label: string; value: string }

export interface VacancyParsed {
  position: string;
  form: VacancyFormKind;
  fullName: string;
  phone: string;
  filialId: number;
  education: string | null;
  experience: string | null;
  answers: VacancyAnswer[];
}

const TEXT_MAX = 1500;
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');

/**
 * Nomzod javoblarini tekshiradi. Hamma savol majburiy. Xato bo'lsa birinchi xato matnini qaytaradi.
 * `lockedFilialId` — QR koddagi filial: u bo'lsa filial savoliga javob shart emas.
 */
export function parseVacancyAnswers(
  input: { position: unknown; answers: unknown },
  ctx: { filialIds: number[]; filialName: (id: number) => string; subjects: string[]; normalizePhone: (raw: string) => string | null; lockedFilialId?: number | null; year: number },
): { ok: true; value: VacancyParsed } | { ok: false; error: string } {
  const position = VACANCY_POSITIONS.find((p) => p.key === input.position);
  if (!position) return { ok: false, error: 'Lavozimni tanlang' };
  const raw = (input.answers && typeof input.answers === 'object' ? input.answers : {}) as Record<string, unknown>;
  const answers: VacancyAnswer[] = [];
  const out: Partial<VacancyParsed> = { position: position.label, form: position.form };
  for (const section of VACANCY_FORMS[position.form]) {
    for (const q of section.questions) {
      let value = '';
      const given = raw[q.key];
      switch (q.type) {
        case 'year': {
          const year = Number(clean(given, 4));
          if (!Number.isInteger(year) || year < 1950 || year > ctx.year - 14) return { ok: false, error: 'Tuğilgan yilingizni töğri yozing (masalan: 1998)' };
          value = String(year);
          break;
        }
        case 'phone': {
          const phone = ctx.normalizePhone(clean(given, 30));
          if (!phone) return { ok: false, error: 'Telefon raqamini töğri kiriting (masalan: 90 123 45 67)' };
          out.phone = phone; value = phone;
          break;
        }
        case 'yesno':
          if (given !== 'Ha' && given !== 'Yöq') return { ok: false, error: `Javob bering: ${q.label}` };
          value = given;
          break;
        case 'choice':
          if (typeof given !== 'string' || !q.options?.includes(given)) return { ok: false, error: `Javob bering: ${q.label}` };
          value = given;
          break;
        case 'subjects': {
          const list = Array.isArray(given) ? [...new Set(given.filter((s): s is string => typeof s === 'string' && ctx.subjects.includes(s)))] : [];
          const other = clean(raw[`${q.key}Other`], 200);
          if (!list.length && !other) return { ok: false, error: 'Qaysi fan (til)dan dars bera olişingizni tanlang' };
          value = [...list, ...(other ? [other] : [])].join(', ');
          break;
        }
        case 'filial': {
          const id = ctx.lockedFilialId ?? Number(given);
          if (!ctx.filialIds.includes(id)) return { ok: false, error: 'Filialni tanlang' };
          out.filialId = id; value = ctx.filialName(id);
          break;
        }
        default: {
          value = clean(given, q.type === 'textarea' ? TEXT_MAX : 200);
          if (!value) return { ok: false, error: `Javob bering: ${q.label}` };
          if (q.key === 'fullName' && value.length < 5) return { ok: false, error: 'Ism-familiyangizni töliq yozing' };
        }
      }
      if (q.key === 'fullName') out.fullName = value;
      if (q.key === 'education' || q.key === 'profession') out.education = value.slice(0, 200);
      if (q.key === 'experience') out.experience = value;
      answers.push({ section: section.title, label: q.label, value });
    }
  }
  return { ok: true, value: { education: null, experience: null, ...out, answers } as VacancyParsed };
}
