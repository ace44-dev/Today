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

## 2-bosqich: kurs rejasi

### 2a: jadval, yuklash, tahrirlash, tasdiqlash (bajarildi)
- [x] Migratsiya `1802100000000-CoursePlans`: `course_plans` (fan noyob, `draft`/`active`) va `course_plan_units` (tartib, nom, daraja 1–4).
- [x] `server/src/course-plans/`: Excel (`exceljs`, sarlavha "Mavzu"/"Daraja") va PDF (`unpdf` + DeepSeek) dan mavzularni o'qish, qoralama saqlash, tahrirlash, tasdiqlash; qayta yuklashda mavzu id lari nom bo'yicha saqlanadi.
- [x] Ruxsatlar: o'qituvchi faqat o'z guruhlari fanlarini yuklaydi va tahrirlaydi, menejer faqat ko'radi, o'chirish faqat superadmin.
- [x] Klient: `course-plans/CoursePlansPage.tsx` (o'qituvchi paneli `/teacher/course-plan`, menejer va superadmin `/admin/course-plans`), menyu bandlari `TeacherLayout`, `ManagerLayout`, `AdminLayout`.
- [x] Tekshiruv: server testlari 132 ta, bazada haqiqiy sinov, klient tsc, eslint, build, brauzerda mock bilan.

### 2b: jurnalda mavzu tanlash va guruh jarayoni (bajarildi)
- [x] Migratsiya `1802200000000-LessonPlanUnit`: `lesson_plans.unit_id` (mavzu o'chsa NULL).
- [x] `GET /course-plans/group/:groupId` (fan rejasi va jarayon: o'tilgan oxirgi mavzu tartibi / jami), `PUT /course-plans/lessons/:lessonId/unit` (dars mavzu matni rejadagi nomga o'zgaradi).
- [x] O'qituvchi jurnali: "Rejadan mavzu tanlash" va "N/M mavzu o'tilgan".
- [x] Savol tuzuvchi panelida "Dars rejalari" sahifasi (o'sha `CoursePlansPage`), `client/public/namuna-kurs-rejasi.xlsx` namuna fayli (testda tekshiriladi).

## 3-bosqich: guruh tavsiyasi (bajarildi)
- [x] `students/group-fit.ts` `rankGroups`: o'z darajasi, o'tilgan mavzusi kamrog'i tepada; mos guruh bo'lmasa yoki hammasi ancha o'tgan bo'lsa yaqin daraja (±1); rejaning 30% dan ko'pi o'tilgan bo'lsa ogohlantirish (taqiq emas).
- [x] `AssignGroupDialog`: "Yaqin daraja" belgisi, reja jarayoni va ogohlantirish.

## 4-bosqich: birinchi oy hisobi (bajarildi)
- [x] Migratsiya `1802300000000-FirstMonthFee`: `group_members.first_month_fee/by/at`.
- [x] `finance/first-month.ts` taklif (darslar ulushi, jadval bo'lmasa kunlar), `GET/POST /finance/first-month`, moliyachi paneli "Birinchi oy".
- [x] `debts()`: birinchi oy = kiritilgan summa (kiritilmagan bo'lsa to'liq oylik), ikkinchi oydan to'liq narx.

## 5-bosqich (qisman)
- [x] Guruhga qo'shilganda o'qituvchiga: guruh qaysi mavzuda ekani; moliyachiga: birinchi oy summasini kiriting.
- [ ] Ota-onaga SMS (shablon va ruxsat qoidasi kutilmoqda).

## 6-bosqich: support (qisman)
- [x] Qoldirilgan dars mavzusi support sahifasida oldindan to'ldiriladi; mavzu endi kurs rejasidan keladi (dars mavzuga bog'langan bo'lsa).
- [x] Support qo'shimcha pul olmaydi (qaror 2026-12-15): dars to'lovi stavkasi va jadvali olib tashlandi.
