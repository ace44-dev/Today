# Guruh imtihoni (1-qadam: test savollari) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Muallif varag'ini butun guruhga tayinlash, imtihonchi planshetga o'quvchilarni to'lqin bilan qo'yadi, mcq/short natija avtomatik hisoblanadi.

**Architecture:** `exam_events` (guruh + qotirilgan varaq) va `exam_sittings` (o'quvchi yozuvi). Toza mantiq (`exam-event-logic.ts`) alohida va testlanadi; servis DB bilan ishlaydi; planshet `exam_tablets` ga `paper` rejimi va `sitting_id` qo'shiladi. Klient: imtihonchi sahifalari + `PaperTestRunner`.

**Tech Stack:** NestJS + TypeORM raw SQL, vitest, React + react-router.

**Spec:** `goyalar/14-moslashuvchan-imtihon.md`

## Global Constraints
- Migratsiya raqami `1801300000000-ExamEvents`; xabarlar o'zbekcha; rollar: `superadmin`, `examiner` (planshet o'qishi: `tablet`).
- Qabul testi (`student_intakes.test_results`, `exam_questions`) o'zgarmaydi.
- Planshet soni 5 (mavjud cheklov).
- 403 emas, 409 (`ConflictException`) o'quvchi/planshet to'qnashuvida.

## Review Focus
- Bir o'quvchi ikki planshetda: 409.
- Muddatdan keyin topshirish: `ended = 'time'`, takror topshirish 409.
- Varaqda `open`/listening/writing/speaking: tayinlash rad.
- Bo'sh guruh va nashr qilinmagan varaq: rad.
- Fan mos kelmasa: rad, `force` bilan o'tadi.

## Tasks

### Task 1: Toza mantiq
**Files:** Create `server/src/exam-events/exam-event-logic.ts`, `exam-event-logic.spec.ts`
**Produces:** `unsupportedReason(paper): string | null`; `buildSnapshot(paper): PaperSnapshot`; `shuffleOrder(ids: number[], seed: number): number[]`; `scoreSitting(snapshot, answers: Record<string, number | string>): { score; maxScore; sections: {sectionId; score; max}[] }`; `normalizeShort(s): string`.
- [ ] Tests: mcq indeks to'g'ri/noto'g'ri; short bo'sh joy va harf farqisiz; bo'sh javob 0; `unsupportedReason` open/listening/writing/speaking uchun matn, faqat general+reading uchun null; `shuffleOrder` bir xil seed bir xil tartib, elementlar saqlanadi.
- [ ] Implement; run `npx vitest run src/exam-events` PASS.

### Task 2: Migratsiya
**Files:** Create `server/src/database/migrations/1801300000000-ExamEvents.ts`
- [ ] `exam_events`, `exam_sittings` (spec jadvallari, UNIQUE, indekslar); `exam_tablets` mode CHECK ga `paper` va `sitting_id integer REFERENCES exam_sittings ON DELETE SET NULL`. Dev bazada ishga tushirish: `npm run migration:run:prod` (yoki dev komandasi), jadvallar borligini `\d` bilan tekshirish.

### Task 3: Servis va controller
**Files:** Create `server/src/exam-events/exam-events.service.ts`, `exam-events.controller.ts`, `exam-events.module.ts`; Modify `app.module.ts`, `exam-tablets/exam-tablets.service.ts` (SELECT/release/assign kengaytirilishi)
**Produces (API):** `POST /exam-events`, `GET /exam-events?date=`, `GET /exam-events/:id`, `POST /exam-events/:id/close`, `POST /exam-sittings/:id/start|cancel|absent|submit`, `GET /exam-sittings/:id/paper`.
- [ ] Service: `createEvent(dto, userId)` (papers.get orqali, tekshiruvlar, a'zolar uchun sitting yaratish), `listEvents(date?)`, `getEvent(id)`, `closeEvent(id)`, `startSitting(id)` (tranzaksiya: bo'sh planshetni qulflash, tartibni aralashtirish, deadline), `cancelSitting`, `markAbsent`, `getPaper(id)` (to'g'ri javobsiz), `submit(id, answers)`.
- [ ] Tablet SELECT assignment ga `sittingId`, `eventTitle` qo'shiladi; `release` `sitting_id` ni ham tozalaydi.
- [ ] `tsc --noEmit` va jonli sinov: skript bilan servisni DB ga qarshi yurgizish (varaq nashr, guruh, start, submit, ball, 409 lar), so'ng test yozuvlarini tozalash.

### Task 4: Klient API va imtihonchi sahifalari
**Files:** Create `client/src/services/examEventsApi.ts`, `client/src/admin/ExamEventsPage.tsx`, `ExamEventPage.tsx`; Modify `App.tsx`, `AdminLayout.tsx`, `ExaminerPanel.tsx`, `qabul/tabletApi.ts`
- [ ] "Imtihon tayinlash" (`/admin/exam/events`), voqea sahifasi (`/admin/exam/events/:id`), bugungi imtihonlar kartalari, natijalar jadvali, planshet yozuvi. Brauzerda mock bilan tekshirish.

### Task 5: Planshet runner
**Files:** Create `client/src/qabul/PaperTestRunner.tsx`; Modify `TabletPage.tsx`, `flowTypes.ts`
- [ ] `mode === 'paper'` da runner (taymer, bo'limlar, mcq/short, tasdiqli topshirish, xatoda qayta urinish), so'rovnoma o'tkazib yuboriladi.

### Task 6: Yakun
- [ ] tsc (server+klient), eslint, vitest, vite build; `goyalar/14` holati; xotira yangilash.
