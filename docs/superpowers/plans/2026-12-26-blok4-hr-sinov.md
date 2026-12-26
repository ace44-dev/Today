# 4-blok (HR va sinov) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sinov jarayoni egasi aytgandek: "Demo kunlik pul / Demo oylik" kunma-kun kamayib ko'rinadi, sinov kunlari tugaganlar o'zi "Sinov tugaganlar" ga tushadi (qabul / yaramadi / ketdi / muddatni cho'zish), sinov testi alohida kiritilmaydi — HR mavzulardan (nashr qilingan qabul varaqlari) savol sonini tanlaydi, zaif mavzulardan ko'proq tushadi; oy o'rtasida kelgan xodim oyligi qolgan kunlarga bo'linadi va demo pullar ayriladi.

**Architecture:** Sof qoidalar `server/src/hr/hr-probation-logic.ts` (yangi, vitest): `probationProgress`, `allocateTopics`. Oylik bo'linishi `computePayroll` ichida (`hr-payroll-logic.ts`). Migratsiya `hr_probations.test_plan jsonb`. Xizmat `hr-probation.service.ts` (overview, test rejasi, muddatni cho'zish), `hr-tests.service.ts` (rejadan savol olish), `hr.service.ts` (ro'yxat filtri `probation_done`). Klient: `ProbationPanel.tsx`, `ProbationQuickAdd.tsx`, `HrPeoplePage.tsx`, `EmployeesPage.tsx`, `hrApi.ts`.

**Tech Stack:** NestJS (ESM, raw SQL), vitest, Postgres; React + Vite.

**Spec:** `docs/superpowers/specs/2026-12-26-uchrashuv-vazifalari-design.md` (4-blok); bandlar 64, 67, 68, 69: `goyalar/27-uchrashuv-2026-12-25.md`.

## Global Constraints
- UI o'zbekcha, ö ç ş ğ bilan. Pul summalarini faqat Yoshulli belgilaydi; HR oylikni faqat ko'radi.
- Migratsiya oldidan baza zaxirasi; vaqt belgisi `1811400000000`.
- `npm run` ishlatilmaydi. Commit egasi so'raganda.

## Mening qarorlarim
- "Mavzu" = HR test varag'i (`hr_test_papers`, purpose `hiring`, nashr qilingan). Har varaqda faol savollar soni ko'rinadi.
- Test rejasi sinov davriga yoziladi (`hr_probations.test_plan` = `[{paperId, count}]`). Reja bo'lmasa eski usul (bo'lim varag'idan tasodifiy) ishlaydi.
- Zaif mavzu: shu xodimning oldingi sinov testlarida shu varaq savollarida xato ulushi. Jami savol soni o'zgarmaydi; xato ulushi > 0 bo'lgan mavzularga ulushi bo'yicha ko'proq (har mavzuda bordan ko'p emas, har tanlangan mavzudan kamida 1).
- Muddatni cho'zish: 1–7 kun, faqat faol davr; `days` oshadi, izohga yoziladi.
- Oy o'rtasi: oylik = oylik × (shu oyda ishlash boshlangan kundan rejadagi ish kunlari / oyning hamma ish kunlari). Boshlanish = birinchi sinov kuni (bo'lmasa ishga qabul sanasi). Demo pullar avvalgidek ayriladi.

## Review Focus
1. Reja savol soni varaqdagi faol savoldan ko'p bo'lsa saqlanmaydi.
2. Varaq keyin nashrdan olinsa yoki savollari o'chsa, test shu mavzusiz qolganidan tuziladi (xato emas).
3. Sinov kuni tugagan, lekin hali qaror qilinmagan xodim "Sinov tugaganlar" da, cho'zilgach "Sinovdagilar" ga qaytadi.
4. Oyning 1-kunidan boshlagan xodimda oylik o'zgarmaydi; ish kuni rejasi yo'q bo'lsa bo'linmaydi.
5. HR test rejasini o'zgartira oladi, lekin pul maydonlarini emas.

---

### Task 1: Sof qoidalar
**Files:** Create `server/src/hr/hr-probation-logic.ts` (+ `.spec.ts`); modify `hr-payroll-logic.ts` (+ spec)
- [ ] `probationProgress({ startDate, days, paidDays, dailyPay, today })` → `{ daysLeft, demoTotal, demoPaid, demoLeft, finished }`.
- [ ] `allocateTopics(plan: {paperId, count, available}[], weak: Map<number, number>)` → `{paperId, count}[]` (jami saqlanadi, mavjuddan oshmaydi).
- [ ] `computePayroll`: `since` oy ichida bo'lsa asosiy oylik ish kunlari ulushiga bo'linadi; natijada `baseFull`, `base`.

### Task 2: Migratsiya
**Files:** Create `server/src/database/migrations/1811400000000-ProbationTestPlan.ts`
- [ ] `hr_probations.test_plan jsonb` (null), revert bilan.

### Task 3: Server
**Files:** `hr-probation.service.ts`, `hr-probation.controller.ts`, `dto/probation.dto.ts`, `hr-tests.service.ts`, `hr.service.ts`, `hr-payroll.service.ts`
- [ ] overview: `progress`, `testPlan`, `topics` (hamma bo'limlar, nashr qilingan qabul varaqlari, savol soni, bo'lim nomi).
- [ ] `PUT employees/:id/probation/test-plan` `{ items: [{paperId, count}] }` (hr, superadmin); `POST employees/:id/probation/extend` `{ days }`.
- [ ] Ro'yxat: `status=probation_done` (sinovda va to'langan kun ≥ kunlar), `status=probation` faqat hali tugamaganlar.
- [ ] Sinov testi: reja bo'lsa `allocateTopics` bo'yicha har varaqdan `pickQuestions`.
- [ ] Oylik: `since` = birinchi sinov kuni yoki ishga qabul sanasi.

### Task 4: Klient
**Files:** `ProbationPanel.tsx`, `ProbationQuickAdd.tsx`, `HrPeoplePage.tsx`, `EmployeesPage.tsx`, `services/hrApi.ts`
- [ ] Nomlar: "Demo kunlik pul", "Demo oylik"; panelda kunma-kun: qolgan kun, olingan / qolgan demo pul.
- [ ] Tab "Sinov tugaganlar" (soni bilan); panelda "Muddatni cho'zish" (+1/+2/+3).
- [ ] "Sinov testi" bo'limi: bo'limlar bo'yicha mavzular, har birida "N ta savol bor", son kiritish, jami.

## Yakun
Server tsc + vitest, klient tsc + eslint + build; haqiqiy bazada tekshiruv (sinov yozuvi, reja, test boshlash, oylik) va tozalash; Playwright (soxta API); server qayta ishga tushadi; yakuniy tekshiruvchi.
