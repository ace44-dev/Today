# Kitob oqimi: test rejasi (filial → ombor → nashriyot)

Bu hujjat testchiga (odam yoki Claude brauzer kengaytmasi) beriladi. U tizim **qanday ishlashi kerakligini** tushuntiradi. Sening vazifang: ko'rsatilgan har bir stsenariyni brauzerda bajarish, **kutilgan natija bilan haqiqiy natijani solishtirish** va farqlarni hisobotga yozish. Kodni o'zgartirma, faqat topilmalarni yoz.

## 0. Xavfsizlik qoidalari

- Faqat **dev muhitda** ishla (`localhost:5173`). Haqiqiy ma'lumot yo'q, lekin baza umumiy: yaratgan yozuvlaringning izohiga `TEST` deb yoz, shunda keyin topiladi.
- **Mavjud yozuvlarni o'chirma** va tahrirlama. Faqat o'zing yaratganingni bekor qilishing mumkin.
- Parollar bu hujjatda yo'q. Ularni loyiha egasi beradi. Parolni hisobotga yozma.
- Bir stsenariy tugamaguncha keyingisiga o'tma. Kutilmagan holatda to'xta va hisobotga yoz.

## 1. Muhit

Kirish: `http://localhost:5173/login`. Kirgandan keyin tizim rolga qarab o'z paneliga o'tkazadi:

| Rol | Panel manzili | Hisob |
|---|---|---|
| Filial xodimi | `http://branch.127.0.0.1.nip.io:5173` | `filial@today.local` (filial nomi: "Urganch filiali") |
| Ombor mudiri | `http://warehouse.127.0.0.1.nip.io:5173` | `ombor@today.local` |
| Nashriyot xodimi | `http://publisher.127.0.0.1.nip.io:5173` | loyiha egasi beradi |

Bir vaqtda bir nechta rolni sinash uchun har rolga alohida brauzer oynasi (inkognito) och, aks holda sessiya almashadi.

## 2. Tizim nima qiladi (umumiy rasm)

Uch tomon bor: **filial** (o'quvchilarga kitob beradi), **markaziy ombor** (filiallarga kitob yuboradi) va **nashriyot/tipografiya** (kitob chop etadi).

```
Filial  --so'rov-->  Ombor  --(omborda yo'q qismi uchun)-->  Tipografiya (nashriyot)
Ombor <--kitob keldi (qabul)--  Tipografiya
Ombor  --yuborma-->  Filial  (filial sanab QABUL qiladi)
Filial  --kitob + pul-->  O'quvchi
Filial  --yig'ilgan pul-->  Ombor mudiri (ombor mudiri "shuncha topshirdi" deb yozadi)
Ombor  --to'lov-->  Nashriyot (ombor mudiri yozadi)
```

Ikki xil pul harakati bor, ularni aralashtirma:

1. **Filial → ombor:** filial qarzi = yuborilgan kitoblar narxi − ombor mudiri yozgan topshirilgan pul.
2. **Ombor (markaz) → nashriyot:** nashriyotga qarz = buyurtma summasi − ombor mudiri yozgan to'lov.

## 3. Kim nimani qila oladi (eng muhim jadval)

Asosiy prinsip: **har bir fakt uni qabul qilgan yoki to'lagan tomon tomonidan yoziladi.** Ikkinchi tomon o'zi uchun foydali yozuvni o'zi kirita olmaydi.

| Amal | Filial | Ombor mudiri | Nashriyot |
|---|---|---|---|
| Kitob so'rovi yaratish / bekor qilish (yuborilmagan bo'lsa) | **Ha** | Yo'q | Yo'q |
| So'rovga yuborma yuborish (qisman mumkin) | Yo'q | **Ha** | Yo'q |
| Yuborma qabul qilish (filial qoldig'i oshadi) | **Ha** | Yo'q | Yo'q |
| Tipografiyaga buyurtma berish | Yo'q | **Ha** | Yo'q |
| Tipografiya bosqichlarini siljitish (yangi → tayyorlanmoqda → tayyor → yetkazilmoqda → yetkazildi) | Yo'q | **Yo'q** | **Ha** |
| Tipografiya buyurtmasini omborga qabul qilish (ombor qoldig'i oshadi) | Yo'q | **Ha** (faqat "yetkazildi" bo'lgach) | Yo'q |
| O'quvchiga kitob berish, o'quvchidan pul olish, berishni bekor qilish | **Ha** | Yo'q | Yo'q |
| Filial topshirgan pulni yozish / bekor qilish | Yo'q (faqat ko'radi) | **Ha** | Yo'q |
| To'lov muddati (kun) sozlash | Yo'q | **Ha** | Yo'q |
| Qoldiqni inventarizatsiya bilan to'g'rilash | Yo'q | **Ha** | Yo'q |
| Kitob buyurtmasi (menejer yaratgan): yangi → ... → yetkazilmoqda | Yo'q | Yo'q | **Ha** |
| Kitob buyurtmasini "yetkazildi" qilish (qabul) | Yo'q | **Ha** ("Nashriyot hisobi" sahifasi, "Qabul qildim") | **Yo'q** |
| Nashriyotga to'lov yozish / tahrirlash / o'chirish | Yo'q | **Ha** | **Yo'q** (faqat ko'radi) |
| Boshqa filial ma'lumotini ko'rish | **Yo'q** | Ha (hammasini) | Yo'q |

"Yo'q" bo'lgan joyda tugma umuman ko'rinmasligi kerak, serverga qo'lda so'rov yuborilsa ham rad etilishi (403) kerak. UIda tugma **ko'rinib turib** ishlamasa, bu xato.

## 4. Hisoblash qoidalari

- Hamma summa so'mda, ko'rinishda ming ajratgich bilan (`54 000`). Ichkarida tiyin aniqligida.
- **Yuborma narxi** = Σ (son × yuborilgan paytdagi katalog narxi). Narx yuborilganda nusxalanadi, keyin katalogda narx o'zgarsa eski yuborma qarzi o'zgarmaydi.
- **Filial qarzi** = Σ yuborma narxi − Σ ombor yozgan to'lovlar (bekor qilinmaganlari).
- **To'lov taqsimoti (FIFO):** pul eng eski yubormadan boshlab yopadi. Bir to'lov bir necha yubormani yopishi mumkin. To'liq yopilgan yuborma "To'langan" bo'ladi.
- **Muddat:** yuborma sanasi + standart muddat (ombor mudiri sozlaydi, 1-120 kun; yuborishda o'zgartirsa bo'ladi). Muddat o'tib yopilmagan yuborma **qizil** (muddati o'tgan). Muddati 3 kun ichida tugaydigan "yaqinlashgan".
- **Qoldiq** = shu joy (ombor yoki filial) bo'yicha barcha harakatlar yig'indisi. Kitob izsiz yo'qolmaydi: har o'zgarish "Harakatlar tarixi"da ko'rinadi.
- **O'quvchiga berish:** olingan pul ≤ kitob narxi × son. O'quvchi qisman to'lasa, keyin "Pul olish" bilan to'ldiriladi; jami olingan pul narxdan oshmaydi. Har bir pul olish **sanasi bilan** tarixda ko'rinadi.
- **Nashriyot hisobi** bo'yicha qarz = buyurtma summasi − to'lovlar. Buyurtma summasi nashriyot "tayyorlashni boshlash"ni bosganda katalog narxi bilan qotadi. Narxi yo'q kitobli buyurtmaga to'lov yozib bo'lmaydi.

## 5. Stsenariylar

Har bir qatorda: **Rol → amal → kutilgan natija.** Natijani "O'tdi / Yiqildi / Qisman" deb belgila va yiqilganda nima ko'rganingni yoz.

### A. Kitob so'rovi va yuborish

| ID | Qadamlar | Kutilgan natija |
|---|---|---|
| A1 | Filial: So'rovlar → Yangi so'rov. Ro'yxatdan 2 kitob tanla, soni yoz, yubor | `SO-YYYY-NNNN` raqamli so'rov paydo bo'ladi, holati "Yangi". Ombor panelida "Filial so'rovlari" yonidagi hisoblagich 1 ga oshadi |
| A2 | Filial: bo'sh so'rov (hech kitob tanlamasdan) yubor | Yuborib bo'lmaydi, aniq xabar chiqadi |
| A3 | Filial: soni 0, manfiy, kasr (1.5) yoki 100 000 kiritib ko'r | Rad etiladi yoki kiritishga yo'l qo'yilmaydi, panel buzilmaydi |
| A4 | Ombor: so'rovni och → omborda bor kitobning bir qismini yubor, to'lov muddatini ko'r | Yuborma `YU-…` yaratiladi. Ombor qoldig'i kamayadi. So'rov holati "Qisman" |
| A5 | Ombor: ombordagidan ko'p son yuborib ko'r | Rad etiladi |
| A6 | Ombor: o'tgan sanani muddat qilib yubor | Rad etiladi (yoki aniq ogohlantirish) |
| A7 | Filial: yo'ldagi yubormani qabul qil | Filial qoldig'i yuborilgan songa oshadi. "Yo'lda" belgisi yo'qoladi. Harakatlar tarixida "yuborma keldi" yozuvi bor |
| A8 | Filial: shu yubormani ikkinchi marta qabul qilishga urin (sahifani yangilamasdan 2 marta bos) | Qoldiq faqat bir marta oshadi, ikkinchisi rad etiladi |
| A9 | Filial: allaqachon yuborilgan so'rovni bekor qilishga urin | Rad etiladi |
| A10 | Filial: yo'ldagi yubormani "Qabul qildim" bilan och. "Keldi" ustunida sonni kamaytir (masalan 6 dan 4 ga) | Qizil "Kamomad: 2 dona" xabari va "Sababi" maydoni chiqadi. Sababsiz "Qabul qilish" bloklanadi |
| A11 | Shu oynada sonni yuborilganidan ko'p yoki manfiy yoz | Tugma bloklanadi (yoki rad etiladi) |
| A12 | Kamomadni sabab bilan qabul qil | Filial qoldig'i faqat 4 ga oshadi. Harakatlar tarixida "(kamomad 2)". So'rov batafsilida "kamomad 2 dona (sabab)". Filial qarzi 4 dona narxida hisoblanadi |
| A13 | Ombor: kamomadli yubormaning so'rovini och | Yuborilmagan qism 2 dona. Ombor uni qayta yubora oladi. Ombor bosh sahifasida "Diqqat talab qiladi"da "N dona kam keldi" va sabab ko'rinadi |

### B. Tipografiya (ombor ↔ nashriyot)

| ID | Qadamlar | Kutilgan natija |
|---|---|---|
| B1 | Ombor: omborda yetmagan kitobni so'rovga bog'lab tipografiyaga buyurtma ber | `TP-…` buyurtma, "Yangi". So'rov holatida tipografiyaga buyurtma berilgani ko'rinadi |
| B2 | Ombor: Tipografiya sahifasida shu buyurtma qatorini tekshir | "Bosqichni siljitish" tugmasi **yo'q**. Faqat "Omborga qabul" paydo bo'ladi, u ham "yetkazildi" bo'lgach |
| B3 | Nashriyot: Ombor buyurtmalari → buyurtmani bosqichma-bosqich siljit (Boshlash → Tayyor → Yetkazishga → Yetkazildi) | Har bosqichda holat o'zgaradi. Ombor panelida holat yangilanadi |
| B4 | Nashriyot "Yetkazildi" bosgach ombor panelida: Tipografiya yonida hisoblagich, "Qabul kutilmoqda" holati | Ha |
| B5 | Ombor: "Omborga qabul" bos, hammasi kelganini tasdiqla | Ombor qoldig'i buyurtma sonicha oshadi. Holat "Omborga qabul qilingan". Qayta qabul qilib bo'lmaydi |
| B7 | Ombor: tipografiyadan kam kelgan buyurtmani qabul qil (sonni kamaytir, sabab yoz) | Ombor qoldig'i faqat kelgan songa oshadi. Buyurtma qatorida "Kamomad N" belgisi |
| B6 | Ombor: "yetkazildi" bo'lmagan buyurtmani qabul qilishga urin (UI orqali imkon bo'lsa) | Rad etiladi |

### C. Filial: o'quvchiga berish va pul

| ID | Qadamlar | Kutilgan natija |
|---|---|---|
| C1 | Filial: O'quvchilar → O'quvchiga berish. O'quvchini ro'yxatdan qidirib tanla, kitob, narx (katalogdan avtomatik), olingan pulni kiritib ber | Filial qoldig'i 1 ga kamayadi. Sotuv ro'yxatda paydo bo'ladi. KPI "Qo'lda qolgan pul" oshadi |
| C2 | Shuni qisman pul (narxning yarmi) bilan qil | O'quvchi "qarzdor" ko'rinadi, qoldiq qarzi narx − olingan |
| C3 | Qarzdor o'quvchiga "Pul olish": qoldiq qarzdan ko'p kiritib ko'r | Rad etiladi |
| C4 | Qoldiq qarzni to'liq ol | O'quvchi "to'langan". "To'lov tarixi"da sana bilan 2 ta yozuv |
| C5 | Ro'yxatda yo'q ismni qo'lda yoz | Qabul qilinadi |
| C6 | Ism bo'sh | Rad etiladi |
| C7 | Filial qoldig'idan ko'p kitob berib ko'r | Rad etiladi |
| C8 | Berishni bekor qil | Kitob filial qoldig'iga qaytadi, sotuv ro'yxatdan yo'qoladi, harakatlar tarixida "Berish bekor qilindi" yozuvi. Ikkinchi marta bekor qilib bo'lmaydi |

### D. Filial pulini omborga topshirish

| ID | Qadamlar | Kutilgan natija |
|---|---|---|
| D1 | Filial: To'lovlar sahifasini och | Tepada "Omborga topshirilgan pullar" va yoniga "Jami qarz", "Muddati o'tgan" kartalari. Jadvalda yuborma, muddat, qoldiq. **Pul yozish tugmasi yo'q** |
| D2 | Ombor: To'lovlar → filial qatoridagi "To'lov" → summa kirit (qarzdan kam) | To'lov yoziladi. Filial qarzi shuncha kamayadi. Filial panelida (sahifani yangila) shu pul va yangi qarz ko'rinadi |
| D3 | Ombor: qarzdan ko'p summa kirit | Rad etiladi |
| D4 | Ombor: kelajak sanasi, 0, manfiy summa | Rad etiladi |
| D5 | Ombor: bitta to'lov bilan ikki yubormani yop | Eng eski yuborma birinchi yopiladi (FIFO) |
| D6 | Ombor: to'lovni bekor qil | Qarz qaytadi. Yozuv ro'yxatdan chiqadi |
| D7 | Muddati o'tgan yuborma bo'lsa | Qizil belgi, "Muddati o'tgan" kartasi 0 emas, ikkala panelda ham |
| D8 | Ombor: "Muddat: N kun" tugmasi bilan standart muddatni o'zgartir | Yangi yuborishda yangi muddat taklif qilinadi. Mavjud yuborma muddatlari o'zgarmaydi |

### E. Ombor ↔ nashriyot hisobi (tipografiya buyurtmasi va to'lov)

Menejer qatnashmaydi. Hisob tipografiya buyurtmalari bo'yicha yuritiladi: summa = omborga **kelgan** son × buyurtma paytidagi narx. Pul tizim orqali o'tmaydi, ombor "to'ladim" deb yozadi.

| ID | Qadamlar | Kutilgan natija |
|---|---|---|
| E1 | Ombor: tipografiyaga buyurtma ber (modalda "taxminan N so'm" ko'rinadi) | Buyurtma yaratiladi, jadvalda "Summa" ustuni ko'rinadi |
| E2 | Nashriyot: Buyurtmalar sahifasi, buyurtmani "Yetkazildi"gacha siljit | Har bosqichda holat o'zgaradi. Nashriyot menyusida "Buyurtmalar", "Kitoblar", "Hisob-kitob", "Vazifalar" bor, eski "Hisobotlar" yo'q |
| E3 | Nashriyot: Hisob-kitob | Qarz, to'langan, yo'lda va to'lovlar ro'yxati ko'rinadi, lekin **"To'lov yozish", tahrirlash, bekor qilish tugmalari yo'q** |
| E4 | Ombor: tipografiya buyurtmasini qabul qil (to'liq) | Nashriyot hisobida buyurtma "To'lanmagan" tabiga o'tadi, qarz summa qadar oshadi |
| E5 | Ombor: kam kelgan buyurtmani qabul qil | Qarz faqat kelgan son bo'yicha hisoblanadi |
| E6 | Ombor: Nashriyot hisobi, "To'lov yozish", summa kirit | To'lov yoziladi, qarz kamayadi. Nashriyot portalida (Hisob-kitob) shu to'lov ko'rinadi |
| E7 | Ombor: qarzdan ko'p summa, 0, kelajak sanasi, 2026-02-31 kirit | Hammasi aniq o'zbekcha xabar bilan rad etiladi (500 xato emas) |
| E8 | Ombor: to'lovni bekor qil (tasdiqlash oynasi chiqadi) | Qarz qaytadi, yozuv ro'yxatdan yo'qoladi. Ikkinchi marta bekor qilib bo'lmaydi |
| E9 | Ko'p to'lov: avval eski buyurtmani yop | Eng eski buyurtma birinchi yopiladi (FIFO), qismi keyingisiga o'tadi |

### F. Ruxsat va xavfsizlik (salbiy testlar)

Quyidagilar **rad etilishi** kerak. UI tugma ko'rsatmasligi yetarli emas, shuning uchun imkon bo'lsa brauzer konsolidan `fetch` bilan serverga to'g'ridan-to'g'ri so'rov yubor (token `sessionStorage`da, `Authorization: Bearer ...`). Kutilgan javob: **403** (yoki 400/404 mantiqiy xatolarda).

| ID | Rol | So'rov | Kutilgan |
|---|---|---|---|
| F1 | Filial | `POST /api/bookflow/payments` | 403 |
| F2 | Filial | `POST /api/bookflow/requests/:id/ship` | 403 |
| F3 | Filial | `POST /api/bookflow/print-orders/:id/receive` | 403 |
| F4 | Filial | `GET /api/bookflow/state` boshqa filial uchun (agar filtr bo'lsa) | Faqat o'z filiali ma'lumoti |
| F5 | Ombor | `POST /api/bookflow/print-orders/:id/advance` | 403 |
| F6 | Ombor | `POST /api/bookflow/hand-out` | 403 |
| F7 | Nashriyot | `POST /api/publisher/payments` | 403 |
| F8 | Nashriyot | `PATCH /api/publisher/payments/:id` va `DELETE` | 403 |
| F9 | Nashriyot | `PATCH /api/publisher/orders/:id/status` bilan `{"status":"delivered"}` | 403 |
| F10 | Nashriyot | `POST /api/bookflow/payments` (filial puli) | 403 |
| F11 | Ombor | `PATCH /api/publisher/orders/:id/status` | 403 |
| F12 | Ombor | `POST /api/publisher/payments` | 201 (ruxsat bor; faqat TEST izohi bilan sinab ko'r va keyin o'zing bekor qil) |
| F13 | Tokensiz | Istalgan `/api/bookflow/*` | 401 |

### G. Interfeys sifati (har uch panelda)

Har sahifani 1440 px va 390 px (telefon) kenglikda och.

- Jadval o'ngga kesilmasin, gorizontal scroll chiqmasin (telefonda jadval ichida aylantirish mumkin).
- Sahifa ochilganda "Ma'lumot yuklanmoqda…" chiqib, keyin yo'qolsin. Server o'chiq bo'lsa qizil xato banneri va "Qayta urinish".
- Bo'sh ro'yxatda tushunarli matn bor (bo'sh oq joy emas).
- Brauzer konsolida **qizil xato yo'q** (har sahifada tekshir).
- Yon panel yig'ilganda ikonka ustida nom tooltipi chiqadi, hisoblagichlar ko'rinadi.
- Brauzer tab sarlavhasi "Sahifa nomi — Today Filial/Ombor/Nashriyot".
- Tugmalar, modallar Esc bilan yopiladi, formada Enter yuboradi.
- Bir xil ma'lumot bir sahifada ikki marta takrorlanmasin (masalan bir xil raqam ikki kartada).
- Pul hamma joyda bir xil formatda va o'ng tomonga tekislangan.

## 6. Ma'lum cheklovlar (xato deb yozma)

- O'quvchi kesimida jami qarz yo'q: har kitob alohida qator.
- Nashriyotga yozilgan to'lovni nashriyot ilovada "tasdiqlay" olmaydi (faqat ko'radi). Nizo ilova tashqarisida hal qilinadi.
- Nashriyot hisobi buxgalter Excel hisobotiga hali ulanmagan.
- Katalogda narxi 0 bo'lgan "Maktab yilnomasi (maxsus nashr)" va test kitob "ddd" bor.
- Kitob buyurtmasi (`book_orders`) va tipografiya buyurtmasi (`bf_print_orders`) hozircha ikki alohida jadval.

## 7. Hisobot formati

Har topilma uchun:

```
ID: (masalan, D3 yoki yangi topilma)
Sahifa/Rol:
Nima qildim:
Kutilgan:
Haqiqiy:
Og'irligi: Jiddiy (pul/ma'lumot noto'g'ri yoki ruxsat buzilgan) / O'rtacha (ish to'xtaydi yoki chalg'itadi) / Kichik (ko'rinish)
Skrinshot:
```

Oxirida qisqa jadval: har ID uchun O'tdi / Yiqildi / Sinalmadi. **Sinalmagan** stsenariylarni sababi bilan (masalan, hisob yo'q) alohida yoz, jim qoldirma.
