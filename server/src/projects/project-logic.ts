/**
 * Davlat loyihalari (2+6, UzEdu, Vaucher) pul va davomat hisobi.
 * Loyiha o'quvchisi oddiy kurs kassasiga, qarzdorlik va rejaga kirmaydi: hamma hisob shu yerda.
 *
 * Qoidalar (Vazirlar Mahkamasining 632-son qarori, 2plus6.uz):
 * - O'quvchi kelgan kunidan boshlab aniq `selfMonths` kalendar oyini o'zi to'laydi (oy oxirida kelsa ham to'liq oy).
 * - Keyingi `stateMonths` oyni davlat to'laydi: oy yakunida, davomatga mutanosib, chegaradan past davomatda to'lamaydi.
 * - Kurs narxi subsidiyadan qimmat bo'lsa, farqni o'quvchi har oy o'zi to'laydi.
 * - Bank (Yonda) orqali kelgan puldan soliq va komissiyalar (`deductionPct`) ayiriladi, naqd farqdan ayirilmaydi.
 * - O'qituvchi faqat haqiqatda tushgan sof puldan `teacherPct` oladi; o'zi to'laydigan oylarda davomatga ko'paytiriladi.
 */

export type PeriodKind = 'self' | 'state';
export type Period = { no: number; kind: PeriodKind; from: string; to: string };
export type PayMethod = 'bank' | 'cash';

const pad = (n: number) => String(n).padStart(2, '0');

/** ISO sanaga kalendar oy qo'shadi; kun yangi oyda bo'lmasa oy oxiriga tushadi (31-yanvar + 1 oy = 28/29-fevral). */
export function addMonthsIso(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12), month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

function addDaysIso(iso: string, days: number): string {
  const t = new Date(`${iso}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}

/** O'quvchining loyiha davrlari: avval o'zi to'laydigan oylar, keyin davlat oylari. */
export function periods(start: string, selfMonths: number, stateMonths: number): Period[] {
  const out: Period[] = [];
  for (let i = 0; i < selfMonths + stateMonths; i += 1) {
    out.push({ no: i + 1, kind: i < selfMonths ? 'self' : 'state', from: addMonthsIso(start, i), to: addDaysIso(addMonthsIso(start, i + 1), -1) });
  }
  return out;
}

export function periodOf(list: Period[], iso: string): Period | null {
  return list.find((p) => p.from <= iso && iso <= p.to) ?? null;
}

/** O'zi to'laydigan davrdagi to'lov: kurs narxi × oylar soni (kunlarga bo'linmaydi). */
export const selfDue = (coursePrice: number, selfMonths: number) => Math.round(coursePrice * selfMonths);

/** Davlat davridagi kutilgan pul: davlat ulushi (kurs narxidan oshmaydi, davomatga mutanosib) va o'quvchi to'laydigan farq. */
export function expectedState(input: { coursePrice: number; stateMonthly: number; attendancePct: number | null; minAttendancePct: number }): { state: number; diff: number } {
  const cap = Math.min(input.coursePrice, input.stateMonthly);
  const pct = input.attendancePct;
  const state = pct === null || pct < input.minAttendancePct ? 0 : Math.round((cap * Math.min(100, pct)) / 100);
  return { state, diff: Math.max(0, Math.round(input.coursePrice - input.stateMonthly)) };
}

/** Sof summa: bank orqali kelgan puldan ayirma olinadi, naqd farqdan olinmaydi. */
export const netAmount = (amount: number, method: PayMethod, deductionPct: number) =>
  method === 'bank' ? Math.round(amount * (1 - deductionPct / 100)) : Math.round(amount);

export const attendancePct = (present: number, marked: number): number | null => (marked > 0 ? Math.round((present / marked) * 100) : null);

/** O'qituvchi ulushi. O'zi to'laydigan davrda davomat belgilanmagan bo'lsa 0 (markaz foydasiga). */
export function teacherEarning(input: { kind: PeriodKind; net: number; teacherPct: number; attendancePct: number | null }): number {
  const base = (input.net * input.teacherPct) / 100;
  if (input.kind === 'state') return Math.round(base);
  return input.attendancePct === null ? 0 : Math.round((base * Math.min(100, input.attendancePct)) / 100);
}

/** Tushgan pul qayerga ketdi: ayirma, o'qituvchi, markaz. Yig'indisi har doim tushgan pulga teng. */
export function centerSplit(input: { gross: number; net: number; teacher: number }) {
  const deductions = input.gross - input.net;
  return { deductions, teacher: input.teacher, center: input.net - input.teacher };
}

export type LedgerPayment = { kind: 'self' | 'diff' | 'state'; periodNo: number | null; amount: number; method: PayMethod; deductionPct: number; paidOn: string };
export type LedgerRow = Period & {
  due: number; received: number; net: number;
  expectedState: number; expectedDiff: number; receivedState: number; receivedDiff: number;
  attendancePct: number | null; ended: boolean; teacher: number; teacherMonth: string | null;
  /** Tizimgacha hisob-kitob qilingan davr: undan pul kutilmaydi, o'qituvchiga yozilmaydi. */
  settled: boolean;
};

/**
 * Bitta o'quvchining davrlar bo'yicha to'liq hisobi.
 * - O'zi to'lagan pul (`self`) davrga bog'lanmaydi: o'zi to'laydigan davrlarga ketma-ket taqsimlanadi.
 * - `diff` va `state` to'lovi aniq davrga yoziladi.
 * - O'qituvchi ulushi faqat davr tugagach va pul tushgan bo'lsa yoziladi; oyi davr tugashi yoki oxirgi to'lov sanasi (qaysi keyin bo'lsa).
 * - Ketgan o'quvchida (`leftAt`) ketgan kunidan keyin boshlanadigan davlat davrlari olinmaydi; o'zi to'laydigan davrlar qoladi.
 * - `settledBefore` dan oldin tugagan davrlar tizimgacha yopilgan: ulardan pul kutilmaydi va o'qituvchiga yozilmaydi.
 */
export function ledger(input: {
  start: string; selfMonths: number; stateMonths: number; coursePrice: number; stateMonthly: number;
  minAttendancePct: number; teacherPct: number; payments: LedgerPayment[]; attendance: { day: string; present: boolean }[];
  today: string; leftAt?: string | null; settledBefore?: string | null;
}): LedgerRow[] {
  const list = periods(input.start, input.selfMonths, input.stateMonths)
    .filter((p) => !(p.kind === 'state' && input.leftAt && p.from > input.leftAt));
  const rows = list.map((p) => {
    const days = input.attendance.filter((a) => a.day >= p.from && a.day <= p.to);
    const att = attendancePct(days.filter((a) => a.present).length, days.length);
    const settled = !!input.settledBefore && p.to < input.settledBefore;
    const exp = settled ? { state: 0, diff: 0 } : p.kind === 'state' ? expectedState({ coursePrice: input.coursePrice, stateMonthly: input.stateMonthly, attendancePct: att, minAttendancePct: input.minAttendancePct }) : { state: 0, diff: 0 };
    return {
      ...p, due: settled ? 0 : p.kind === 'self' ? Math.round(input.coursePrice) : exp.state + exp.diff, settled,
      received: 0, net: 0, expectedState: exp.state, expectedDiff: exp.diff, receivedState: 0, receivedDiff: 0,
      attendancePct: att, ended: input.today > p.to, teacher: 0, teacherMonth: null as string | null, lastPaid: '',
    };
  });
  const add = (row: (typeof rows)[number], amount: number, pay: LedgerPayment) => {
    row.received += amount;
    row.net += netAmount(amount, pay.method, pay.deductionPct);
    if (pay.kind === 'state') row.receivedState += amount;
    if (pay.kind === 'diff') row.receivedDiff += amount;
    if (pay.paidOn > row.lastPaid) row.lastPaid = pay.paidOn;
  };
  const selfRows = rows.filter((r) => r.kind === 'self' && !r.settled);
  for (const pay of [...input.payments].sort((a, b) => a.paidOn.localeCompare(b.paidOn))) {
    if (pay.kind !== 'self') {
      const row = rows.find((r) => r.no === pay.periodNo);
      if (row) add(row, Math.round(pay.amount), pay);
      continue;
    }
    let left = Math.round(pay.amount);
    for (const row of selfRows) {
      if (left <= 0) break;
      const take = Math.min(left, Math.max(0, row.due - row.received));
      if (take > 0) { add(row, take, pay); left -= take; }
    }
    if (left > 0 && selfRows.length) add(selfRows[selfRows.length - 1], left, pay);
  }
  return rows.map(({ lastPaid, ...row }) => {
    if (!row.ended || row.net <= 0 || row.settled) return row;
    const teacher = teacherEarning({ kind: row.kind, net: row.net, teacherPct: input.teacherPct, attendancePct: row.attendancePct });
    const month = (lastPaid > row.to ? lastPaid : row.to).slice(0, 7);
    return { ...row, teacher, teacherMonth: teacher > 0 ? month : null };
  });
}

/**
 * Moliyachi oylik planidagi 2+6 o'quvchi qismi: shu oyda boshlangan davrlar bo'yicha o'quvchi to'laydigan pul.
 * O'zi to'laydigan davrda — to'liq summa, davlat davrida — faqat o'quvchi to'laydigan farq (davlat puli moliyachiga bog'liq emas).
 * Tushgan pul kutilgandan oshmaydi; tizimgacha yopilgan davrlar kirmaydi.
 */
export function studentPartInMonth(rows: LedgerRow[], month: string): { expected: number; paid: number } {
  let expected = 0;
  let paid = 0;
  for (const r of rows) {
    if (r.settled || !r.from.startsWith(`${month}-`)) continue;
    const due = r.kind === 'self' ? r.due : r.expectedDiff;
    const got = r.kind === 'self' ? r.received : r.receivedDiff;
    expected += Math.max(0, due);
    paid += Math.max(0, Math.min(got, due));
  }
  return { expected, paid };
}
