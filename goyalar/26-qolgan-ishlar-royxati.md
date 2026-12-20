# Qolgan ishlar va muammolar ro'yxati

**Holat:** Jonli ro'yxat · **Sana:** 2026-12-17

Loyiha to'liq ko'rib chiqildi: kod, baza, xavfsizlik, testlar, hujjatlar. Quyida hamma ochiq ish bir joyda, muhimligi bo'yicha. Bajarilgach qatorni o'chiring yoki "Bajarildi" deb belgilang.

## Hozirgi holat (qisqa)

- Server: `tsc` toza, `vitest` 276 test o'tgan. Klient: `tsc` va `eslint` toza.
- Bazada fake/mock ma'lumot tozalangan, faqat sinov ma'lumotlari qolgan (5-bo'lim).
- **Commit qilinmagan: 133 ta o'zgargan fayl** (oxirgi commit `44c4cef`). Hammasi faqat bitta kompyuterda.

## 1. Eng muhim (birinchi navbatda)

| # | Ish | Nima uchun |
|---|---|---|
| 1 | **Commit va push** | 133 ta fayl, bir necha kunlik ish yo'qolishi mumkin. Azizbek ham shu repoga push qiladi, birlashtirishda ziddiyat chiqishi mumkin. |
| 2 | **Brauzerda haqiqiy hisoblar bilan sinash** | Superadmin va menejer parolini bilmaganim uchun yangi ekranlar bosib ko'rilmagan (3-bo'lim). |
| 3 | **Productionga chiqarishdan oldin** migratsiyalar: `npm run migration:run:prod` | Yangi: `1801800000000` dan `1804900000000` gacha. Azizbekning `1802600000000` va `1803100000000` ham bor. Server ishga tushganda ularni o'zi qo'llaydi, lekin avval zaxira nusxa oling. |

## 2. Qaror kerak (sizdan)

- ~~**Kitob tushumi** hisobotda~~ **Hal qilindi (2026-12-18):** hisobot o'quvchilar kitob uchun to'lagan pulni (`book_income` ko'rinishi, `bf_sale_payments`, bekor qilinmagan sotuvlar) ko'rsatadi. Filialdan omborga topshirilgan pul (`bf_payments`) ichki hisob-kitob bo'lgani uchun qo'shilmaydi. Kitob bloki markaziy, shuning uchun bitta filial kesimida 0 qoladi. Migratsiya `1805000000000-BookIncomeView`.
- **Azizbek migratsiyalarini** dev bazaga qo'llash ruxsati (qabul savol banki va yangi alifbo).
- **Sinov ma'lumotlarini o'chirish** (5-bo'lim).
- **Shartnoma va elektron imzo** (`17-shartnoma-elektron-imzo.md`): qilinadimi yoki yo'qmi, hali noma'lum.
- **Daraja chegaralari** (35 / 60 / 80 foiz) va CEFR qism sonlari tasdig'i.

## 3. Brauzerda tekshirilishi kerak (kod va baza tekshirilgan, ekran emas)

- Shovot menejeri bilan kirganda Urganch ma'lumotlari (qabul, guruh, to'lov, imtihon, tadbir) ko'rinmasligi.
- Yangi filial ("Yangibozor") yaratib, hamma bo'lim 0 ko'rsatishi (xodimlar va oyliklar tuzatilgan).
- Filial paneli chap ustuni (superadmin, ko'p filialli yurist). Yurist bir nechta filialda hali sinalmagan.
- O'qituvchilar sahifasi: yaratish, rasm yuklash, parol yangilash, faol/nofaol.
- O'quvchilar va "Imtihonsiz qolganlar" bo'limlari, belgidagi raqam.
- Kartadan guruhga qo'yish, "orqaga" tugmasi.
- Ota-ona PDF'lari (psixologik va test natijasi): chop etish oynasida bir bet bo'lishi.
- O'quvchini filialdan filialga ko'chirish to'liq oqimi (bazada sinalgan, ekranda emas).
- Imtihon uchun alohida login-parol va kirish qulfi taymeri haqiqiy guruh imtihonida.
- Qabul varag'ini haqiqiy abituriyent bilan o'tkazish (yozma ishni imtihonchi baholaydi).

## 4. Filiallar bo'yicha qolgan ishlar

- **Planshetga bir martalik ulash kodi.** QILINDI (2026-12-18): imtihonchi «Planşetlar» sahifasida kod yaratadi (10 daqiqa, bir marta), planshet kirish sahifasida «Planşetni kod bilan ulaş» orqali ulanadi (`POST auth/tablet-pair`, migratsiya 1805100000000). Eslatma: Shovot filialida `tablet` rolli hisob yo'q, superadmin yaratishi kerak.
- **"Urganch" standart qiymati** majburiy `filial_id` ustunlarida turibdi. Olib tashlash uchun seed-demo.mjs, test-scenarios.sql va test/api.e2e-spec.ts dagi ~35 INSERT tuzatilishi kerak. Ilova o'zi filialni aniq yozadi (buni `filial-insert-guard.spec.ts` kuzatadi), shuning uchun shoshilinch emas.
- **Bazada qator himoyasi (RLS) yo'q.** Cheklash faqat server kodida, ikki filialli testlar bilan tekshirilgan. Istasangiz, keyinroq qo'shiladi.
- **Kurs rejalari** (`course-plans.service.ts`): boshqaruvchi uchun fanlar ro'yxati hamma filial guruhlaridan olinadi. Kichik, katalog markaziy bo'lgani uchun xavfsizlikka tegmaydi.
- **Hisobot jadvalida filial ustuni** o'rniga U/Sh belgi qo'yilgan (faqat "Hammasi" rejimida). Hamma ro'yxatda emas.
- **Telegram** moduli ko'rib chiqildi (2026-12-18): bot faqat o'qituvchini bog'laydi; qotirilgan `'Urganch'` nomi o'rniga o'qituvchining haqiqiy filiali chiqadi. Menejerga Telegram xabari hali yo'q.
- Yangi filial yaratilganda unga **kitob kaliti** avtomatik beriladi; filialga kitob buyurtmachisi (rol "Filial") qo'shilmaguncha kitob bo'limi bo'sh turadi. Bu kutilgan holat.

## 5. Sinov ma'lumotlari (o'chirish kerak)

Dev bazada sinov uchun qo'shilgan:
- `exam_papers.id = 74` "SINOV · IELTS qabul varağı" va uning bo'limlari, savollari.
- Abituriyent "Sinov IELTS (SINOV)", id `6e945923-b4a2-43ac-bca1-8e842bb5a63c`, va uning qabul imtihoni.
- Audio fayl `server/uploads/sinov-listening.wav`.
- Dev planshetlar id 6 va 7 ("Imtihon 1/2", Urganch). Bular kerak bo'lsa qolsin.
- Filial "Yangibozor" (foydalanuvchi sinov uchun yaratgan) va shu filialga kirgan sinov hisoblari.
- Ko'chirish sinovidagi o'quvchi "Alibek Allaberganov" hozir Shovotda, guruhsiz.

## 6. Xavfsizlik va texnik qarz

- **`npm audit`:** (2026-12-18 ko'rib chiqildi, o'zgartirilmadi)
  - Server: 8 ta zaiflik hammasi bitta paketdan (`exceljs` ichki qismlari: `glob`, `unzipper`, `uuid`). `npm audit fix --force` exceljs'ni eski 1.7.0 ga tushiradi (buzadi), shuning uchun tegilmadi. Excel faqat `workbook.xlsx.load(buffer)` bilan o'qiladi (u `jszip` ishlatadi, `unzipper` emas) va faqat kirgan xodim yuklaydi: zaiflik real ishlamaydi. Exceljs yangi versiyasi chiqsa yangilang.
  - Klient: 1 ta jiddiy: `vite` 8.3.0–8.3.6 dev serverida masofadan kod bajarish. **Faqat dev server**, productionga ta'sir qilmaydi. `npm audit fix` tuzatadi.
- **HTTP sarlavhalari:** asosiy sarlavhalar (`nosniff`, `X-Frame-Options`, `Referrer-Policy`) allaqachon bor; 2026-12-18 da productionda `Strict-Transport-Security` qo'shildi (`server/src/main.ts`). `helmet` paketi kerak emas.
- **Tezlik cheklovi** o'zimizning oddiy guard (`common/rate-limit.guard.ts`), xotirada. Server bir nusxada bo'lsa yetadi; bir nechta nusxa bo'lsa `@nestjs/throttler` ga o'tish kerak (fayl ichida yozilgan).
- **Imtihon login qulfi** ham xotirada: server qayta ishga tushsa qulflar tozalanadi.
- **CI** (`.github/workflows/ci.yml`) faqat `tsc`, unit testlar va build ishlatadi. **E2E testlar** (`npm run test:e2e`) CI'da yo'q, klientda umuman avtomatik test yo'q.
- **Avtomatik zaxira nusxa yo'q.** `docs/DEPLOY.md` da qo'lda `pg_dump` yozilgan. Productionda jadval bo'yicha (cron) zaxira va tiklash sinovi kerak.
- **Fayl yuklash** cheklovlari bor (rasm 5 MB, hujjat 20 MB, audio), yuklangan fayllar `server/uploads/` da diskda. Productionda hajm va zaxirasini rejalash kerak.
- `HomePage.tsx` juda katta (60 KB dan ortiq), bo'laklarga ajratish foydali bo'lardi (shoshilinch emas).

## 7. Filialdan tashqari, ilgari qolgan katta ishlar

- **Speaking imtihoni** (mavzu yuklanadi, AI baholaydi). Hali yo'q.
- **Yozma ishni AI baholashi.** QILINDI (2026-12-18): baholash oynasida «AI taklifi» tugmasi (`POST exam-sittings/:id/ai-suggest`, DeepSeek). AI faqat taklif beradi, ballni imtihonchi tasdiqlaydi. Brauzerda tekshirilmagan.
- **Qabul savol banki:** test endi har bosqichda bankdagi savolni 15 tagacha oladi (kamida 5 ta faol savol kerak); 10 yoki 11 ta bo'lsa ham test ishlaydi, o'tish qoidasi 80% (15 dan 3 xato, 10 dan 2 xato). Savollar ko'p bo'lsa yaxshiroq (Huquq, Rus tili, IELTS'da hozir 10 tadan; muallif paneli orqali to'ldiriladi).
- **SAT Math** (Desmos kabi chizma) va ona tilida yozma kabi maxsus savol turlari (`23-imtihon-qismlari-va-savol-turlari.md`).
- **Support hisobi:** to'lov va KPI qoidasi (`18-support-qoldirilgan-dars.md`).
- **Telegram xabari menejerga** (yangi arizalar, imtihonsiz qolganlar uchun).
- **Davomat KPI summasi** (menejer olgan davomat uchun) qoidasi yozilmagan.
- **Guruh almashtirish, muzlatish** va **keyingi oy to'lov eslatmasi** (`22-oquvchi-keyingi-oylar.md`).
- **`site_teachers`** (saytdagi o'qituvchilar bo'limi) ma'lumoti.
- Filial va ombor panellaridagi takrorlarni tozalash; katalogdagi "Maktab yilnomasi" narxi 0 va test kitob "ddd" (README "Mayda ishlar").

## 8. Hujjatlar

- `docs/TEST-REJA.md`, `docs/CHEKLOVLAR.md`, `docs/DEPLOY.md` filiallar va yangi migratsiyalardan oldingi holatda. Filial qoidalari uchun `goyalar/25-filiallar.md` va reja `docs/superpowers/plans/2026-12-17-filiallar.md` bor, `DEPLOY.md` ga qo'shilmagan.
- Imtihon login-paroli, kurslar katalogi va o'quvchi ko'chirish uchun alohida hujjat yo'q (faqat kodda va chat eslatmalarida).
- Yangi xodim uchun qisqa "loyiha qanday ishga tushadi" bo'limi `README.md` da yangilanishi kerak (planshet, kurs katalogi, filiallar).

## Tavsiya etilgan tartib

1. Commit va push (shu zahoti).
2. Shovot menejeri bilan brauzer sinovi (3-bo'lim), topilgan xatolarni tuzatish.
3. Sinov ma'lumotlarini tozalash, Azizbek migratsiyalarini qo'llash.
4. Avtomatik zaxira nusxa (cron namunasi `docs/DEPLOY.md` da).
5. Qabul savol bankini to'ldirish (ixtiyoriy: ko'proq savol, test aralash tushadi).
6. Speaking (yozma ishni AI baholash qilindi).
7. (Planshet ulash kodi qilindi.)
