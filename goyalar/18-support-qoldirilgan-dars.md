# Support: qoldirilgan dars, to'lov va KPI

Holat: g'oya, qisman kodda bor. Sana: 2026-12-14. Bog'liq: [16](16-guruhga-biriktirish-va-dars-reja.md).

## G'oya
O'qituvchi har dars uchun pul oladi. O'quvchi darsga kelmasa:
1. O'quvchi **o'sha mavzu bilan** support ro'yxatiga tushadi.
2. **Support** o'sha mavzuni keyin o'tib beradi.
3. O'qituvchidagi shu dars puli **supportga o'tadi**. Agar pul o'tkazilmasa (berilmaydigan bo'lsa), supportga **KPI** beriladi.

## Bugungi holat (kodda)
- `makeup_lessons` jadvali, `syncMakeups` (makeups-sync.ts): "kelmadi" yozuvi qoldirilgan dars qatorini ochadi va support o'qituvchilarga bildirishnoma yuboradi. Statuslar: open, assigned, done, cancelled. `topic` maydoni bor, `makeup_settings.makeup_from` sanadan boshlaydi.
- `support.` subdomen va `support_teacher` roli, `MakeupsPage mode="support"` bor.
- **Yo'q (tekshirish kerak):** mavzuning kurs rejasidan avtomatik olinishi, o'qituvchidan supportga pul o'tishi, support KPI hisobi.

## Bog'lanish
Mavzu avtomatik olinishi uchun **to'liq dars rejasi** (kurikulum) kerak, [16](16-guruhga-biriktirish-va-dars-reja.md) dagi kabi: reja to'liq yuklanadi, bo'linmaydi.

## Ochiq savollar
- Pul o'qituvchidan supportga qachon o'tadi: dars o'tilganidami, oy oxiridami? Kim tasdiqlaydi?
- "Berilmaydigan" holat qachon: sababli yo'qlik, o'quvchi qaytib kelmasa, yoki boshqa qoida?
- Support KPI qiymati va davomat KPI (`lesson_plans.attendance_kpi`) bilan qanday bog'lanadi.
- Bir mavzuni bir nechta o'quvchi qoldirsa, support ularni bir darsda o'tadimi?

## Javob (2026-12-14, keyingi suhbat)
Supportga pul **faqat qo'shimcha (qoldirilgan) dars o'tib bergani uchun** qoladi. Ya'ni o'qituvchidan supportga "o'tkazish" emas: o'qituvchi o'z darsi uchun oladi, support esa shu qo'shimcha dars uchun alohida oladi. KPI qoidasi hali aniqlanmagan.


## Qaror (2026-12-15): support qo'shimcha pul olmaydi
Support teacher qoldirilgan darsni o'tib bergani uchun alohida pul olmaydi: u o'z ishini qiladi, oyligi alohida belgilanadi. Kodda `supportRate`, support dars to'lovi jadvali va "Dars to'lovi" kartasi support uchun olib tashlandi (`makeup_settings.support_rate` ustuni bazada qoldi, ishlatilmaydi). Keyin kerak bo'lsa, stavkani qaytarish oson: `getSettings`/`updateSettings` va `pay()` ga `support_rate` qo'shiladi.
