# KPI tizimi: qoidalar, yozuvlar, tushunarli sahifa

**Holat:** qurildi (2026-12-15), real HTTP sinov (superadmin paroli) qolgan. Migratsiya `1802500000000`.

## Maqsad
KPI bitta joyda boshqariladi. Superadmin "qaysi ishga qancha KPI" ekanini qoidalar jadvalida o'zi belgilaydi. Xodim o'z KPI'sini, superadmin hammaning KPI'sini va u qayerdan kelganini ko'radi. Sahifa noutbukda (1366 px) gorizontal scrollsiz sig'adi.

## Qarorlar
- **Qoidalar jadvali `kpi_rules`:** kalit, rol, nom, summa (so'm), faol/faol emas. Summa 0 bo'lsa KPI yozilmaydi.
- **Yangi ish turlari uchun `kpi_entries`:** ish bo'lganda KPI darrov yoziladi (summa o'sha paytdagi qoidadan), qoida keyin o'zgarsa o'tgan yozuv o'zgarmaydi. Bir ish uchun bir marta (`rule_key + ref_type + ref_id` noyob).
- **Eski manbalar saqlanadi** (o'zgarish xavfi kam): natija (`teacher_results.kpi`), davomat (`lesson_plans.attendance_kpi`), tadbir (`event_roles.kpi`). Ularning summasi endi qoidalardan olinadi (natija turlari va davomat). Tadbir summasi tadbirning o'zida belgilanadi, qoidalar sahifasida eslatma bor.
- **Boshlang'ich qoidalar:** to'liq anketa (menejer), davomat (o'qituvchi va menejer), natija turlari (cefr, ielts, toefl, milliy, olimpiada, boshqa), nashr qilingan imtihon varag'i (muallif). Yangi qoidalar 0 so'm bilan yaratiladi, superadmin summani qo'yadi.
- **Qo'lda baho (yaxshi, o'rtacha, yomon)** qo'shimcha bonus sifatida qoladi.
- **To'liq anketa:** anketa saqlanganda 0 ta yetishmasa (`level = complete`) KPI menejerga yoziladi.

## 2-bosqich (2026-12-15, foydalanuvchi talabi)
- Yuqoridagi raqamli kartalar olib tashlandi ("biznes egasiga kerak emas"); "Qoidalar" birinchi bo'lim, rol bo'yicha bloklar ("O'qituvchilar uchun").
- **Yangi qoida qo'shish:** rol, ish nomi, summa. Bunday qoida `kind = manual`: superadmin "Xodimlar" bo'limida xodimni ochib "KPI qo'shish" bilan beradi (faqat qoidadagi rolga tegishli xodimga). Xato bo'lsa "Tarix"da bekor qilinadi (faqat qo'lda berilganlar).
- **Daraja jadvali:** natija qoidalari (`result_*`) uchun `kpi_rules.levels` (`[{label, amount}]`). Bo'lsa, o'qituvchi natija yuklaganda ro'yxatdan daraja tanlaydi (`score` = daraja nomi), KPI daraja summasidan. Boshlang'ich takliflar: CEFR (A2 5000 ... C2 25000), IELTS (5.5 8000 ... 8.0 30000); superadmin o'zgartiradi. Daraja jadvali bo'sh bo'lsa avvalgidek bitta umumiy summa.
- Migratsiya `1802600000000`. Endpointlar: `POST /kpi/rules`, `POST /kpi/awards`, `DELETE /kpi/awards/:id`.

## Sahifa (superadmin `/admin/kpi`)
Uch bo'lim: **Qoidalar**, **Xodimlar** (oylik, KPI manbalar bo'yicha, qo'lda baho), **Tarix** (kim, qachon, nima uchun, qancha).

## Qilinmagan
- Qabul testiga savol qo'shgani uchun KPI (savollar ommaviy yuklanadi, keyin alohida hal qilinadi).
- Tadbir summasini ham shu jadvalga ko'chirish.
- Boshqa sahifalarni noutbuk uchun moslash (avval faqat KPI).
