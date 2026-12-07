/**
 * Yuridik panel uchun namuna (demo) ma'lumotlar — faqat dev rejimida, saqlangan ma'lumot bo'lmaganda ishlaydi.
 * Sanalar bugunga nisbatan hisoblanadi, shuning uchun "muddati o'tgan" va "yaqin 7 kun" har doim to'g'ri chiqadi.
 * `calcBonus` parametr sifatida beriladi (legalStore bilan aylanma import bo'lmasligi uchun).
 */
import type { CaseCategory, CaseNote, CaseOutcome, CaseSource, CaseStatus, LegalCase, Priority } from './legalStore';
import type { Channel, Collection, Contact, PaymentPromise, PromiseStatus, Stage } from './collectionStore';

const DAY = 86_400_000;
const dateAt = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString().slice(0, 10);
const stampAt = (offsetDays: number, hour = 11) => {
  const d = new Date(Date.now() + offsetDays * DAY);
  d.setUTCHours(hour, 20, 0, 0);
  return d.toISOString();
};

const YURIST = 'Sherzod Qodirov';

type Spec = {
  n: number; student: string; group: string; category: CaseCategory; source: CaseSource; priority: Priority;
  title: string; description: string; amount: number; status: CaseStatus; createdBy: string; createdDaysAgo: number;
  taken?: boolean; notes?: [number, string][];
  outcome?: CaseOutcome; recovered?: number; resolvedDaysAgo?: number; bonusPaidDaysAgo?: number;
  stage: Stage; stageDaysAgo: number;
  promises?: [number, number, PromiseStatus][]; // [kun siljishi, summa, holat]
  contacts?: [number, Channel, string][]; // [kun siljishi, kanal, natija]
};

const SPECS: Spec[] = [
  {
    n: 1, student: 'Aziza Karimova', group: 'IELTS 7.0 · kechki', category: 'debt', source: 'finance', priority: 'high',
    title: '3 oylik kurs to‘lovi qarzi', description: 'Mart–may oylari uchun to‘lov amalga oshirilmagan. Ota-onasi qo‘ng‘iroqqa javob bermayapti.',
    amount: 2_400_000, status: 'in_progress', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 34, taken: true,
    notes: [[-30, 'Shartnoma nusxasi va to‘lov tarixi moliya bo‘limidan olindi.'], [-12, 'Ogohlantirish xati ro‘yxatdan o‘tkazilgan pochta orqali yuborildi.']],
    stage: 'court', stageDaysAgo: 5,
    promises: [[-20, 800_000, 'broken'], [-6, 800_000, 'pending']],
    contacts: [[-28, 'call', 'Onasi bilan gaplashildi, oyligi kechikayotganini aytdi.'], [-19, 'sms', 'To‘lov jadvali Telegram orqali yuborildi.'], [-5, 'letter', 'Da‘vo arizasi tayyorlanib, sudga topshirildi.']],
  },
  {
    n: 2, student: 'Jasur Toshmatov', group: 'Matematika 9-sinf', category: 'refusal', source: 'finance', priority: 'normal',
    title: 'Qolgan qismini to‘lashdan bosh tortdi', description: 'Kursni yarmida to‘xtatgan, qolgan to‘lovni “dars sifatidan norozi” deb rad etmoqda.',
    amount: 1_800_000, status: 'in_progress', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 22, taken: true,
    notes: [[-18, 'Shartnomaning 4.2-bandi bo‘yicha qaytarilmaydigan qism aniqlandi.']],
    stage: 'claim', stageDaysAgo: 9,
    promises: [[-15, 600_000, 'kept'], [2, 600_000, 'pending']],
    contacts: [[-20, 'call', 'Otasi bilan suhbat: norozilik sababini yozma bildirishga kelishildi.'], [-9, 'visit', 'Markazda uchrashuv bo‘ldi, bo‘lib to‘lashga rozi.']],
  },
  {
    n: 3, student: 'Madina Rahimova', group: 'General English B1', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Oylik to‘lov qarzi', description: 'Joriy oy uchun to‘lov muddati o‘tgan.',
    amount: 1_200_000, status: 'new', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 1,
    stage: 'reminder', stageDaysAgo: 1,
  },
  {
    n: 4, student: 'Sardor Yusupov', group: 'SAT intensiv', category: 'contract', source: 'academic', priority: 'high',
    title: 'Shartnoma bo‘yicha nizo: qaytarish talabi', description: 'To‘liq to‘lovdan keyin kursni tark etdi va pulni qaytarishni talab qilmoqda.',
    amount: 3_600_000, status: 'in_progress', createdBy: 'Dilshod Rasulov (O‘quv bo‘limi)', createdDaysAgo: 17, taken: true,
    notes: [[-14, 'Davomat hisoboti: 12 darsdan 3 tasiga kelgan.']],
    stage: 'notice', stageDaysAgo: 7,
    promises: [[-3, 1_200_000, 'pending']],
    contacts: [[-15, 'call', 'Talabini yozma shaklda berishni so‘radik.'], [-7, 'letter', 'Ogohlantirish xati topshirildi.']],
  },
  {
    n: 5, student: 'Dilnoza Ergasheva', group: 'Rus tili A2', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Qisman to‘lanmagan kurs', description: 'Birinchi bosqich to‘lovi qilingan, ikkinchisi kechikmoqda.',
    amount: 900_000, status: 'in_progress', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 9, taken: true,
    stage: 'reminder', stageDaysAgo: 4,
    promises: [[5, 450_000, 'pending']],
    contacts: [[-4, 'call', 'Ish haqi kelishi bilan to‘laydi, 5 kundan keyin.']],
  },
  {
    n: 6, student: 'Otabek Nurmatov', group: 'IELTS 6.5 · ertalabki', category: 'refusal', source: 'finance', priority: 'high',
    title: 'To‘lashdan bosh tortish', description: 'Imtihon natijasidan norozi, ikkinchi qism to‘lovini rad etmoqda.',
    amount: 2_100_000, status: 'in_progress', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 26, taken: true,
    stage: 'claim', stageDaysAgo: 3,
    promises: [[-14, 700_000, 'broken'], [-1, 700_000, 'pending']],
    contacts: [[-24, 'call', 'Telefon o‘chirilgan.'], [-14, 'visit', 'Uchrashuvda 14 kundan keyin to‘lashga va‘da berdi.'], [-3, 'sms', 'Eslatma va da‘vo haqida ogohlantirish yuborildi.']],
  },
  {
    n: 7, student: 'Shahzoda Umarova', group: 'Kimyo abituriyent', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Oylik to‘lov qarzi', description: 'Ikki oylik to‘lov kechikkan.',
    amount: 1_500_000, status: 'new', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 2,
    stage: 'reminder', stageDaysAgo: 2,
  },
  {
    n: 8, student: 'Bekzod Aliyev', group: 'Dasturlash · Frontend', category: 'contract', source: 'other', priority: 'normal',
    title: 'Shartnoma shartlari bo‘yicha kelishmovchilik', description: 'Bo‘lib to‘lash grafigini o‘zboshimchalik bilan o‘zgartirgan.',
    amount: 2_700_000, status: 'in_progress', createdBy: 'Bosh ofis', createdDaysAgo: 13, taken: true,
    stage: 'notice', stageDaysAgo: 6,
    promises: [[9, 900_000, 'pending']],
    contacts: [[-10, 'call', 'Yangi grafik taklif qilindi, o‘ylab ko‘radi.'], [-6, 'letter', 'Ogohlantirish xati yuborildi.']],
  },
  {
    n: 9, student: 'Gulnora Saidova', group: 'Biologiya abituriyent', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Qarzni bo‘lib to‘lash kelishuvi', description: 'Qarz bo‘yicha bo‘lib to‘lash kelishuvi tuzilgan, nazorat qilinmoqda.',
    amount: 1_050_000, status: 'in_progress', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 31, taken: true,
    stage: 'settled', stageDaysAgo: 10,
    promises: [[-10, 525_000, 'kept'], [1, 525_000, 'pending']],
    contacts: [[-12, 'visit', 'Kelishuv imzolandi: ikki bosqichda to‘laydi.'], [-10, 'call', 'Birinchi to‘lov kelib tushdi.']],
  },
  {
    n: 10, student: 'Rustam Karimov', group: 'Ingliz tili B2', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Kurs to‘lovi qarzi', description: 'To‘liq qarz.', amount: 1_600_000, status: 'resolved', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 28, taken: true,
    outcome: 'paid', recovered: 1_600_000, resolvedDaysAgo: 3, stage: 'settled', stageDaysAgo: 3,
    contacts: [[-10, 'call', 'To‘lashga rozi bo‘ldi.'], [-3, 'visit', 'Qarz naqd to‘landi, kvitansiya berildi.']],
  },
  {
    n: 11, student: 'Nigora Hasanova', group: 'IELTS 6.0', category: 'refusal', source: 'finance', priority: 'high',
    title: 'To‘lashdan bosh tortish', description: 'Ikkinchi bosqich to‘lovi rad etilgan.', amount: 2_000_000, status: 'resolved', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 70, taken: true,
    outcome: 'plan', recovered: 2_000_000, resolvedDaysAgo: 40, bonusPaidDaysAgo: 30, stage: 'settled', stageDaysAgo: 40,
    contacts: [[-55, 'call', 'Bo‘lib to‘lashni taklif qildik.'], [-40, 'visit', 'Kelishuv imzolandi.']],
  },
  {
    n: 12, student: 'Timur Ismoilov', group: 'Matematika 11-sinf', category: 'other', source: 'academic', priority: 'normal',
    title: 'Kursdan chiqish va qarzni yopish', description: 'Oilaviy sabab bilan kursdan chiqdi.', amount: 900_000, status: 'resolved', createdBy: 'Dilshod Rasulov (O‘quv bo‘limi)', createdDaysAgo: 90, taken: true,
    outcome: 'withdrawn', recovered: 600_000, resolvedDaysAgo: 75, bonusPaidDaysAgo: 65, stage: 'settled', stageDaysAgo: 75,
  },
  {
    n: 13, student: 'Laylo Abdullayeva', group: 'Rus tili A1', category: 'debt', source: 'finance', priority: 'normal',
    title: 'Kurs to‘lovi qarzi', description: 'Manzil noma‘lum, aloqaga chiqmaydi.', amount: 750_000, status: 'failed', createdBy: 'Malika Yo‘ldosheva (Moliya)', createdDaysAgo: 80, taken: true,
    notes: [[-50, 'Hal bo‘lmadi: manzil va telefon o‘zgargan, topib bo‘lmadi.']],
    resolvedDaysAgo: 50, stage: 'notice', stageDaysAgo: 55,
  },
];

export function demoCases(calcBonus: (recovered: number) => number): LegalCase[] {
  return SPECS.map((s) => {
    const resolved = s.status === 'resolved' || s.status === 'failed';
    const notes: CaseNote[] = (s.notes ?? []).map(([day, text], i) => ({ id: `demo-note-${s.n}-${i}`, authorName: YURIST, text, at: stampAt(day) }));
    return {
      id: `demo-case-${s.n}`, source: s.source, category: s.category, priority: s.priority, title: s.title, description: s.description,
      studentId: `demo-student-${s.n}`, studentName: s.student, groupName: s.group, amount: s.amount, status: s.status,
      createdByName: s.createdBy, createdAt: stampAt(-s.createdDaysAgo, 9), updatedAt: stampAt(-(s.resolvedDaysAgo ?? 0)),
      assigneeName: s.taken ? YURIST : null, notes, outcome: s.outcome ?? null,
      recoveredAmount: s.recovered ?? 0, resolvedAt: resolved && s.resolvedDaysAgo !== undefined ? stampAt(-s.resolvedDaysAgo) : null,
      bonus: s.status === 'resolved' ? calcBonus(s.recovered ?? s.amount) : 0,
      bonusPaidAt: s.bonusPaidDaysAgo !== undefined ? stampAt(-s.bonusPaidDaysAgo) : null,
    };
  });
}

export function demoCollections(): Record<string, Collection> {
  const byCase: Record<string, Collection> = {};
  for (const s of SPECS) {
    const promises: PaymentPromise[] = (s.promises ?? []).map(([day, amount, status], i) => ({
      id: `demo-pr-${s.n}-${i}`, date: dateAt(day), amount, status, createdAt: stampAt(Math.min(day, 0) - 3),
    }));
    const contacts: Contact[] = (s.contacts ?? []).map(([day, channel, result], i) => ({
      id: `demo-ct-${s.n}-${i}`, channel, result, authorName: YURIST, at: stampAt(day, 10 + (i % 5)),
    })).sort((a, b) => b.at.localeCompare(a.at));
    byCase[`demo-case-${s.n}`] = { stage: s.stage, stageAt: stampAt(-s.stageDaysAgo), promises, contacts };
  }
  return byCase;
}
