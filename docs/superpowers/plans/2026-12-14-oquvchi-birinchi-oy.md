# O'quvchi birinchi oyi: reja

**Maqsad:** o'quvchi markazga kelgandan birinchi oy oxirigacha hamma qadam tizimda ko'rinsin va to'g'ri hisoblansin.
**Manba:** goyalar/16, 18, 19. **Qarorlar (2026-12-14):** tartib tasdiqlandi; birinchi oy summasini tizim kunlar bo'yicha taklif qiladi, moliyachi tahrirlaydi; kech qo'shilishda ogohlantirish (blok emas); kurs rejasi har fanga bitta va to'liq yuklanadi; support faqat qo'shimcha dars puli oladi; shartnoma keyin.

## Bosqichlar (har biridan keyin tizim ishlab turadi)
1. **O'quvchi yo'li ekrani.** `GET /students/:id/journey` (toza mantiq `journey.ts`), profil sahifasida 6 qadamli yo'l: anketa, imtihon, kelishuv, guruh, birinchi dars, birinchi to'lov. Holat, sana, kim, kechikish belgisi.
2. **Kurs rejasi.** `course_plans`, `course_plan_units`; o'qituvchi Excel/Word/PDF yuklaydi, mavzularga ajratiladi, tasdiqlanadi; jurnalda mavzu rejadan tanlanadi.
3. **Guruh tavsiyasi.** Ball: daraja, o'tilgan mavzu ulushi, bo'sh joy, qulay vaqt (`preferred_times` bilan `schedule`). Mos guruh yo'q bo'lsa eng yaqinlari jarayon bo'yicha; kech qo'shilishda ogohlantirish, menejer baribir qo'sha oladi.
4. **Birinchi oy hisobi.** `group_members` ga birinchi dars sanasi va birinchi oy summasi; tizim `monthly_fee / oylik darslar soni x qolgan darslar` taklif qiladi, moliyachi tahrirlaydi; `finance.service.ts debts()` birinchi oyni shu summa bilan, ikkinchi oydan `monthly_fee` bilan hisoblaydi.
5. **Birinchi dars xabarlari.** O'qituvchiga qaysi mavzudan kelgani, ota-onaga SMS.
6. **Support.** Qoldirilgan dars mavzusi rejadan, support qo'shimcha dars puli.
Keyin: jonli jarayon xaritasi (React Flow), real HTTP sinov.

## 1-bosqich vazifalari
- [x] `server/src/students/journey.ts` + `journey.spec.ts`: `buildJourney(input, now)`; kechikish chegaralari `OVERDUE_DAYS`.
- [x] `StudentsService.journey(id)` va `GET /students/:id/journey` (superadmin, manager, accountant).
- [x] Klient: `getStudentJourney`, `admin/JourneyTimeline.tsx`, `StudentProfilePage` tepasiga qo'yish.
- [x] tsc, vitest, eslint, build; brauzerda mock bilan tekshirish.
