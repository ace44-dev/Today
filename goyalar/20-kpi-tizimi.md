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


## 2026-12-15: yakuniy qaror (qayta qurildi)
- KPI faqat ish **100% bajarilganda** beriladi. "Yaxshi/o'rtacha/yomon" baho tizimi butunlay olib tashlandi.
- KPI sahifasi ikki bo'lim: **"Nimaga KPI beriladi"** (bitta jadval, rol bo'yicha guruhlangan; summa maydondan chiqilganda va "Faol" almashganda o'zi saqlanadi, natija uchun daraja jadvali) va **"Oy hisobi"** (xodimlar: oylik + KPI; xodim ochilganda KPI qayerdan kelgani shu yerning o'zida ko'rinadi, alohida Tarix bo'limi yo'q). Yangi ishni KPI sahifasining o'zida qo'shib bo'lmaydi, qo'lda KPI berish ham yo'q.
- Oylik bitta joyda: `users.monthly_salary` ("Oyliklar" bo'limi).
- Vazifalar bo'limida alohida imkon bor: vazifaga "bajarilsa KPI" summasi qo'yiladi va butun rolga berish mumkin (`tasks.kpi_amount`, `kpi_entries.rule_key = 'task'`). KPI sahifasi bilan bog'liq emas.
- KPI olib qo'yish (jarima, sabab majburiy) Xodimlar qatorida: `kpi_entries.rule_key = 'penalty'`, manfiy summa; Tarixdan qaytariladi. Foydalanuvchi bu fikrni hali tasdiqlamagan.
- Migratsiya `1802700000000`.

- 2026-12-15 (keyingi tuzatish): KPI sahifasi uch bo'lim: **KPI summalari** (rol bo'yicha alohida kartalar, qatorlar orasi ochiq, avtomatik saqlash), **Oy hisobi** (oylik fondi/KPI/to'lanadigan jami tilelari, xodim qatorida manbalar bo'yicha rangli chiziq, qidiruv, rol filtri, saralash, CSV) va **KPI tarixi** (kunlar bo'yicha guruhlangan; oy, xodim, ish turi filtri; jarimani qaytarish).
- 2026-12-15: moliyachi (accountant) ishlari uchun KPI: `deal_agreed` (suhbatda "Kelishildi" qarori), `first_month_set` (birinchi oy summasi), `payment_recorded` (har bir to'lov; to'lov o'chirilsa KPI ham o'chadi). Summa 0 dan boshlanadi, superadmin belgilaydi. KPI faqat qoidadagi rolga yoziladi (to'lovni superadmin kiritsa, moliyachi KPI'si yozilmaydi). `kpi_entries.ref_id` matn bo'ldi (anketa raqami uuid; oldingi `Number(uuid)` xatosi tuzatildi). Migratsiya `1802800000000`.
