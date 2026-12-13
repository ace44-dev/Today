# Qabul anketasi (menejer): kurslar, ko'p telefon, chala saqlash
**Holat:** Bajarildi (foydalanuvchi tasdig'i kutilmoqda) · **Sana:** 2026-12-13

**Foydalanuvchi talabi:** suhbat bosqichi olib tashlandi; anketa quyidagicha o'zgardi.

## Nima qilindi
- **Telefon:** bitta asosiy raqam va "+" tugmasi bilan istalgancha qo'shimcha raqam (o'quvchi, ota, ona uchun alohida). Ma'lumot `extra_phones` (jsonb), `phone2` = birinchi qo'shimcha raqam (eski joylar uchun).
- **Sinf:** "Tayyorlov sinfi" olib tashlandi.
- **Talaba:** sinf "Talaba" bo'lsa, o'qish joyi universitetlar ro'yxati (ComboField), undan keyin fakultet tanlanadi. Ro'yxat taxminiy (`client/src/qabul/universities.ts`), qo'lda yozish ham mumkin.
- **Kurslar:** "Qiziqtirgan fanlar" o'rniga plakatdagi kurslar ro'yxati (davomiyligi bilan), tepasida "bir nechta kurs tanlash mumkin" ogohlantirishi. Maktab fanlari uchun har fanga "Oddiy kurs" / "Milliy sertifikat". Ro'yxat ikki joyda: `client/src/qabul/courses.ts` va `server/src/students/courses.ts` (nomlar bir xil bo'lishi shart).
- **Kurslar ixcham:** yuqorida yo'nalish tugmalari (Ingliz tili, SAT [English va Math alohida], Boshqa tillar, Maktab fanlari, Kids, Prezident maktabi). Ichida kurslari borlari bosilsa pastda ochiladi, bir nechtasini birga ochish mumkin; tanlanganlar "Tanlangan" qatorida ko'rinadi. CEFR daraja (A1-C2) tanlash olib tashlandi.
- **Imtihon fanlari:** kurslardan serverda avtomatik hisoblanadi (`examSubjectsOf`), chunki imtihon savol banki fan nomi bo'yicha ishlaydi. Testi yo'q kurslar (Koreys, Nemis, Kids...) imtihon fani bermaydi.
- **Qulay dars vaqti:** 07–09, 09–11, 11–13, 13–16, 16–18, 18–20 (qo'lyozmadan).
- **Ota-ona:** "kasbi" o'rniga "ish joyi", bo'lim nomi "Ota-ona va qo'shimcha ma'lumotlar", har biriga ko'p telefon.
- **Olib tashlandi:** "O'qishdan maqsad", "Saqlashga rozilik" (bazadagi `consent=true` cheklovi ham olib tashlandi).
- **Chala saqlash:** faqat ism-familiya majburiy. Qolgan maydon bo'sh bo'lsa ham saqlanadi.
- **To'liqlik rangi:** 0 ta yetishmasa yashil, 1-2 ta sariq, 3 va undan ko'p qizil (`PARTIAL_MAX_MISSING`). Server hisoblaydi (`students/completeness.ts`), klient shu qoidani ko'rsatadi. O'quvchilar ro'yxati va karta sahifasida (menejer va superadmin) "Anketa" belgisi bor.

## Ochiq / keyingi
- **KPI hisobi hali yo'q:** rang tayyor, lekin menejerga KPI berish (faqat to'liq anketa) alohida hisoblanmagan. Kerak bo'lsa `registered_by` bo'yicha to'liq anketalar sonini hisobotga qo'shamiz.
- Fizika va Geografiya endi tanlanmaydi (plakatda yo'q), lekin ularning savol banki bazada turibdi.
- Ota yoki ona bo'lmasa anketa "to'liq" bo'la olmaydi (ikkalasi ham talab qilinadi).
- Eski `intake/extract` (AI) endpoint serverda qoldi, klient ishlatmaydi.
- Productionda `npm run migration:run:prod` (1800800000000-StudentIntakeCourses).
