# 6-blok (Testlar: Namuna / Yuklash / Tekshirish) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Test kiritiladigan har joyda uchta tugma: **Namuna** (fanga mos Excel shablon), **Yuklash** (Excel/PDF/Word/TXT dan savollar, 50 tagacha), **Tekshirish** (hamma to'g'ri javob A da turgan, chop etish uchun sahifa). Mavzu testida 1-darajada uchalasi, 2–3-darajada Yuklash + Tekshirish. Natija "10 dan 7 · 70 %" ko'rinishida.

**Architecture:** Server: `server/src/common/question-template.ts` (exceljs shablon, sof funksiya + test), `server/src/hr/question-files.controller.ts` (`GET tests/files/template`, `POST tests/files/import` — mavjud `HrTestImportService` qayta ishlatiladi; rollar superadmin, hr, examiner, author, head_teacher). Klient: `client/src/components/QuestionFileTools.tsx` (uch tugma + chop etish oynasi), mavzu testi dialogi va HR test muharririga ulanadi.

**Tech Stack:** NestJS (ESM), exceljs, vitest; React + Vite.

**Spec:** `docs/superpowers/specs/2026-12-26-uchrashuv-vazifalari-design.md` (6-blok); bandlar 59, 60, 61: `goyalar/27-uchrashuv-2026-12-25.md`.

## Global Constraints
- UI o'zbekcha, ö ç ş ğ bilan. `npm run` ishlatilmaydi. Commit egasi so'raganda. Migratsiya yo'q.

## Mening qarorlarim
- Shablon ustunlari: `Savol | A | B | C | D | To'g'ri javob | Izoh` (mavjud Excel o'qish shunga mos). Fanga qarab 2 ta namuna qator: matematika, ingliz tili, rus tili, boshqa fan.
- "Tekshirish" — brauzerning chop etish oynasi (PDF saqlash mumkin): har savol, to'g'ri javob A da, qolganlari B, C, D.
- Yuklangan savollar mavjudlari oxiriga qo'shiladi; mavzu testida 50 dan oshganini kesib, xabar beradi. AI javobi ishonchsiz savollar belgilanadi (mavzu testida izoh bilan).
- Natija: mavzu testi natijalari ro'yxatida "7 / 10 · 70 %".

## Review Focus
1. Shablon yuklab olinib o'zgartirilmasdan qayta yuklansa, 2 ta namuna savol to'g'ri o'qiladi.
2. 50 dan ortiq savolli fayl mavzu testini buzmaydi (kesiladi, xabar chiqadi).
3. 2 ta variantli savol "Tekshirish"da faqat A, B bilan chiqadi.
4. Imtihonchi (examiner) va savol tuzuvchi (author) yuklay oladi; o'quvchi yoki o'qituvchi yuklay olmaydi.
5. Chop etish oynasida savol matnidagi HTML ishlamaydi (matn sifatida chiqadi).

---

### Task 1: Server
**Files:** Create `server/src/common/question-template.ts`, `server/src/common/question-template.spec.ts`, `server/src/hr/question-files.controller.ts`; Modify `server/src/hr/hr.module.ts`.
- `subjectSample(subject?: string): string[][]` — 2 namuna qator.
- `buildQuestionTemplate(subject?: string): Promise<Buffer>`.
- Test: shablon buferi `readSheet` + `parseSheetRows` orqali 2 savolga aylanadi; matematika namunasi matematikaga oid.

### Task 2: Klient
**Files:** Create `client/src/components/QuestionFileTools.tsx`; Modify `client/src/course-plans/TopicTestsDialog.tsx`, `client/src/admin/HrTestEditorPage.tsx`.

## Yakun
Server tsc + vitest, klient tsc + eslint + build; Playwright (soxta API); server qayta ishga tushadi; yakuniy tekshiruvchi.
