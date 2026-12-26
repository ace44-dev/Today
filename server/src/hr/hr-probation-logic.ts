/** Sinov davri: sof qoidalar (bazasiz). */
import { isAutoCorrect, kindOf, type Answer, type TestItem } from './hr-test-logic.js';

/** Demo kunlik pul kunma-kun: necha kun qoldi, qancha olindi va qancha qoldi. */
export function probationProgress(input: { days: number; paidDays: number; dailyPay: number }) {
  const days = Math.max(0, Math.round(input.days));
  const paid = Math.min(days, Math.max(0, Math.round(input.paidDays)));
  const daily = Math.max(0, Number(input.dailyPay) || 0);
  const demoTotal = Math.round(days * daily);
  const demoPaid = Math.round(paid * daily);
  return { daysLeft: days - paid, demoTotal, demoPaid, demoLeft: demoTotal - demoPaid, finished: paid >= days };
}

/**
 * Sinov testi yo'riqnoma darslaridagi savollardan tuziladi (har dars bitta mavzu). Savolning bazadagi id'si yo'q,
 * shuning uchun `hr_tests.items` dagi `qid` manfiy: -(dars × 1000 + tartib + 1); `hr_test_questions` id'lari bilan to'qnashmaydi.
 * Bitta darsda ko'pi bilan 50 savol (QUIZ_MAX), shuning uchun 1000 yetadi.
 */
export function lessonQid(lessonId: number, index: number): number {
  return -(lessonId * 1000 + index + 1);
}

export function lessonOfQid(qid: number): number | undefined {
  return qid < 0 ? Math.floor(-qid / 1000) : undefined;
}

/** `paperId` — mavzu id'si (endi yo'riqnoma darsi id'si). */
export type TopicPlan = { paperId: number; count: number; available: number };

/**
 * Sinov testi rejasi: HR har mavzudan nechta savol olishni yozgan. Zaif mavzularga (oldingi testlarda xato ulushi `weak`)
 * ko'proq savol o'tkaziladi, jami saqlanadi, har mavzuda bordan ko'p emas va har tanlangan mavzudan kamida 1 ta.
 */
export function allocateTopics(plan: readonly TopicPlan[], weak: ReadonlyMap<number, number>): { paperId: number; count: number }[] {
  const rows = plan
    .map((p) => ({ paperId: p.paperId, available: Math.max(0, Math.floor(p.available)), count: Math.min(Math.max(0, Math.floor(p.count)), Math.max(0, Math.floor(p.available))) }))
    .filter((p) => p.count > 0);
  const total = rows.reduce((s, r) => s + r.count, 0);
  const weight = (id: number) => 1 + Math.max(0, Math.min(1, weak.get(id) ?? 0)) * 2;
  if (!rows.some((r) => (weak.get(r.paperId) ?? 0) > 0)) return rows.map(({ paperId, count }) => ({ paperId, count }));
  // Har mavzuga 1 ta, qolganini og'irlik × rejadagi son bo'yicha taqsimlaymiz (bordan oshirmay).
  const out = rows.map((r) => ({ ...r, give: 1 }));
  let left = total - out.length;
  while (left > 0) {
    const open = out.filter((r) => r.give < r.available);
    if (!open.length) break;
    // Eng katta "kerak" ulushiga ega mavzuga navbatdagi savol.
    open.sort((a, b) => (b.count * weight(b.paperId)) / (b.give + 1) - (a.count * weight(a.paperId)) / (a.give + 1) || a.paperId - b.paperId);
    open[0].give += 1;
    left -= 1;
  }
  return out.map((r) => ({ paperId: r.paperId, count: r.give }));
}

/** Oldingi sinov testlaridan har mavzu (varaq) bo'yicha xato ulushi (0..1); ochiq (yozma) savollar hisoblanmaydi. */
export function weakTopics(tests: readonly { items: TestItem[]; answers: Answer[] | null }[], paperOf: ReadonlyMap<number, number>): Map<number, number> {
  const asked = new Map<number, number>();
  const wrong = new Map<number, number>();
  for (const test of tests) {
    test.items.forEach((item, i) => {
      const paper = paperOf.get(item.qid);
      if (paper === undefined || kindOf(item) === 'open') return;
      asked.set(paper, (asked.get(paper) ?? 0) + 1);
      if (!isAutoCorrect(item, test.answers?.[i] ?? undefined)) wrong.set(paper, (wrong.get(paper) ?? 0) + 1);
    });
  }
  const out = new Map<number, number>();
  for (const [paper, n] of asked) out.set(paper, Math.round(((wrong.get(paper) ?? 0) / n) * 100) / 100);
  return out;
}
