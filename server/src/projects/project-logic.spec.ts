import { describe, expect, it } from 'vitest';
import {
  addMonthsIso, attendancePct, centerSplit, expectedState, ledger, netAmount, periodOf, periods, selfDue, studentPartInMonth, teacherEarning, type LedgerRow,
} from './project-logic.js';

describe('addMonthsIso', () => {
  it('kalendar oyi qo‘shadi', () => {
    expect(addMonthsIso('2027-01-15', 2)).toBe('2027-03-15');
    expect(addMonthsIso('2026-12-20', 1)).toBe('2027-01-20');
  });
  it('oy oxiridagi kunni qisqa oyga moslaydi', () => {
    expect(addMonthsIso('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsIso('2028-01-31', 1)).toBe('2028-02-29');
  });
});

describe('periods', () => {
  it('2+6: oy oxirida kelsa ham 2 to‘liq oy o‘zi, keyin 6 oy davlat', () => {
    const p = periods('2027-01-25', 2, 6);
    expect(p).toHaveLength(8);
    expect(p[0]).toEqual({ no: 1, kind: 'self', from: '2027-01-25', to: '2027-02-24' });
    expect(p[1]).toEqual({ no: 2, kind: 'self', from: '2027-02-25', to: '2027-03-24' });
    expect(p[2]).toEqual({ no: 3, kind: 'state', from: '2027-03-25', to: '2027-04-24' });
    expect(p[7].to).toBe('2027-09-24');
  });
  it('o‘zi to‘laydigan oy bo‘lmasa (UzEdu) hammasi davlat', () => {
    expect(periods('2027-02-01', 0, 3).map((x) => x.kind)).toEqual(['state', 'state', 'state']);
  });
  it('periodOf sanani davrga topadi', () => {
    const p = periods('2027-01-15', 2, 6);
    expect(periodOf(p, '2027-03-14')?.no).toBe(2);
    expect(periodOf(p, '2027-03-15')?.no).toBe(3);
    expect(periodOf(p, '2027-01-14')).toBeNull();
    expect(periodOf(p, '2027-09-15')).toBeNull();
  });
});

describe('pul hisobi', () => {
  it('birinchi davr: kurs narxi × o‘zi to‘laydigan oylar (kunlarga bo‘linmaydi)', () => {
    expect(selfDue(450000, 2)).toBe(900000);
  });
  it('davlat kutilgan summasi: chegaradan past davomat — 0, aks holda davomatga mutanosib', () => {
    expect(expectedState({ coursePrice: 450000, stateMonthly: 412000, attendancePct: 65, minAttendancePct: 70 })).toEqual({ state: 0, diff: 38000 });
    expect(expectedState({ coursePrice: 450000, stateMonthly: 412000, attendancePct: 100, minAttendancePct: 70 })).toEqual({ state: 412000, diff: 38000 });
    expect(expectedState({ coursePrice: 450000, stateMonthly: 412000, attendancePct: 80, minAttendancePct: 70 })).toEqual({ state: 329600, diff: 38000 });
  });
  it('kurs narxi subsidiyadan arzon bo‘lsa davlat kurs narxidan ortiq to‘lamaydi, farq 0', () => {
    expect(expectedState({ coursePrice: 380000, stateMonthly: 412000, attendancePct: 100, minAttendancePct: 70 })).toEqual({ state: 380000, diff: 0 });
  });
  it('davomat belgilanmagan bo‘lsa kutilgan davlat puli 0', () => {
    expect(expectedState({ coursePrice: 450000, stateMonthly: 412000, attendancePct: null, minAttendancePct: 70 }).state).toBe(0);
  });
  it('bank orqali kelgan puldan ayirma olinadi, naqddan olinmaydi', () => {
    expect(netAmount(380000, 'bank', 10.5)).toBe(340100);
    expect(netAmount(70000, 'cash', 10.5)).toBe(70000);
  });
  it('davomat foizi: kelgan / belgilangan; belgisiz — null', () => {
    expect(attendancePct(8, 10)).toBe(80);
    expect(attendancePct(0, 0)).toBeNull();
  });
});

describe('o‘qituvchi ulushi', () => {
  it('davlat davri: tushgan sof puldan foiz', () => {
    expect(teacherEarning({ kind: 'state', net: 410100, teacherPct: 30, attendancePct: 90 })).toBe(123030);
  });
  it('o‘zi to‘laydigan davr: sof pul × foiz × davomat; davomat belgilanmagan bo‘lsa 0', () => {
    expect(teacherEarning({ kind: 'self', net: 402750, teacherPct: 30, attendancePct: 80 })).toBe(96660);
    expect(teacherEarning({ kind: 'self', net: 402750, teacherPct: 30, attendancePct: null })).toBe(0);
  });
  it('markaz hech qachon minusga chiqmaydi: ayirma + o‘qituvchi ≤ tushgan', () => {
    const s = centerSplit({ gross: 450000, net: 410100, teacher: 123030 });
    expect(s).toEqual({ deductions: 39900, teacher: 123030, center: 287070 });
    expect(s.deductions + s.teacher + s.center).toBe(450000);
  });
});

describe('ledger', () => {
  const base = { start: '2027-01-15', selfMonths: 2, stateMonths: 6, coursePrice: 450000, stateMonthly: 412000, minAttendancePct: 70, teacherPct: 30 };
  const days = (from: string, n: number, presentEvery = 1) => Array.from({ length: n }, (_, i) => {
    const d = new Date(`${from}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + i * 2);
    return { day: d.toISOString().slice(0, 10), present: i % presentEvery === 0 };
  });

  it('o‘zi to‘lagan puli davrlarga ketma-ket taqsimlanadi, o‘qituvchi davr tugagach oladi', () => {
    const rows = ledger({
      ...base,
      payments: [{ kind: 'self', periodNo: null, amount: 900000, method: 'bank', deductionPct: 10, paidOn: '2027-01-15' }],
      attendance: days('2027-01-16', 10),
      today: '2027-02-20',
    });
    expect(rows[0]).toMatchObject({ no: 1, kind: 'self', due: 450000, received: 450000, net: 405000, attendancePct: 100, ended: true, teacher: 121500, teacherMonth: '2027-02' });
    expect(rows[1]).toMatchObject({ no: 2, kind: 'self', due: 450000, received: 450000, ended: false, teacher: 0, teacherMonth: null });
  });

  it('davlat davri: kutilgan davomatga qarab, o‘qituvchi tushgan sof puldan oladi va oyi pul tushgan sana', () => {
    const rows = ledger({
      ...base,
      payments: [
        { kind: 'state', periodNo: 3, amount: 380000, method: 'bank', deductionPct: 10.5, paidOn: '2027-05-10' },
        { kind: 'diff', periodNo: 3, amount: 38000, method: 'cash', deductionPct: 10.5, paidOn: '2027-03-20' },
      ],
      attendance: days('2027-03-16', 10, 1),
      today: '2027-05-12',
    });
    const r = rows[2];
    expect(r).toMatchObject({ no: 3, kind: 'state', expectedState: 412000, expectedDiff: 38000, receivedState: 380000, receivedDiff: 38000, net: 378100, teacher: 113430, teacherMonth: '2027-05' });
  });

  it('pul tushmagan davrda o‘qituvchiga hech narsa yozilmaydi', () => {
    const rows = ledger({ ...base, payments: [], attendance: days('2027-03-16', 10), today: '2027-06-01' });
    expect(rows[2]).toMatchObject({ received: 0, teacher: 0, teacherMonth: null });
  });

  it('o‘zi to‘lamagan o‘quvchi: qarz shu davrning o‘zida ko‘rinadi', () => {
    const rows = ledger({ ...base, payments: [{ kind: 'self', periodNo: null, amount: 300000, method: 'bank', deductionPct: 10.5, paidOn: '2027-01-15' }], attendance: [], today: '2027-01-20' });
    expect(rows[0]).toMatchObject({ due: 450000, received: 300000 });
    expect(rows[1]).toMatchObject({ due: 450000, received: 0 });
  });
});

describe('ledger: tizimgacha yopilgan davrlar (settledBefore)', () => {
  const base = { start: '2026-10-01', selfMonths: 2, stateMonths: 6, coursePrice: 500000, stateMonthly: 412000, minAttendancePct: 70, teacherPct: 30 };
  it('tizimgacha tugagan davrlar kutilmaydi va o‘qituvchiga yozilmaydi, keyingilari odatdagidek', () => {
    const rows = ledger({ ...base, payments: [], attendance: [], today: '2026-12-28', settledBefore: '2026-12-01' });
    expect(rows[0]).toMatchObject({ no: 1, kind: 'self', due: 0, settled: true, teacher: 0 });
    expect(rows[1]).toMatchObject({ no: 2, kind: 'self', due: 0, settled: true });
    expect(rows[2]).toMatchObject({ no: 3, kind: 'state', settled: false, expectedDiff: 88000 });
  });
  it('o‘zi to‘lagan puli yopilgan davrlarga emas, keyingi ochiq davrga tushadi', () => {
    const rows = ledger({ ...base, start: '2026-11-01', payments: [{ kind: 'self', periodNo: null, amount: 500000, method: 'cash', deductionPct: 0, paidOn: '2026-12-05' }], attendance: [], today: '2026-12-28', settledBefore: '2026-12-01' });
    expect(rows[0]).toMatchObject({ no: 1, due: 0, received: 0, settled: true });
    expect(rows[1]).toMatchObject({ no: 2, due: 500000, received: 500000, settled: false });
  });
});

describe('studentPartInMonth: moliyachi planidagi 2+6 o‘quvchi qismi', () => {
  const row = (over: Partial<LedgerRow>): LedgerRow => ({
    no: 1, kind: 'self', from: '2026-12-05', to: '2027-01-04', due: 500000, received: 0, net: 0,
    expectedState: 0, expectedDiff: 0, receivedState: 0, receivedDiff: 0, attendancePct: null, ended: false,
    teacher: 0, teacherMonth: null, settled: false, ...over,
  });

  it('oyda boshlangan o‘zi to‘laydigan davr kutiladi, tushgani kutilgandan oshmaydi', () => {
    expect(studentPartInMonth([row({ received: 700000 })], '2026-12')).toEqual({ expected: 500000, paid: 500000 });
  });

  it('davlat davrida faqat o‘quvchi to‘laydigan farq kiradi, davlat puli kirmaydi', () => {
    const state = row({ kind: 'state', due: 0, expectedState: 400000, receivedState: 400000, expectedDiff: 100000, receivedDiff: 40000 });
    expect(studentPartInMonth([state], '2026-12')).toEqual({ expected: 100000, paid: 40000 });
  });

  it('boshqa oyda boshlangan va tizimgacha yopilgan davrlar kirmaydi', () => {
    expect(studentPartInMonth([row({ from: '2026-11-05' }), row({ settled: true })], '2026-12')).toEqual({ expected: 0, paid: 0 });
  });
});
