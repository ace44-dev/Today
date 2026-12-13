# Today Ta'lim Markazi

React + Tailwind (client) va NestJS + PostgreSQL (server) asosidagi o'quv markazi tizimi: sayt, boshqaruv paneli (qabul, guruhlar, moliya, kitob aylanishi), o'qituvchi va o'quvchi uchun Telegram mini-ilovalar va Telegram bot.

> **Holat:** dastur «qanday bo'lsa shunday» topshiriladi (o'rnatish va qo'llab-quvvatlash kirmaydi). Ma'lum cheklovlar: [docs/CHEKLOVLAR.md](docs/CHEKLOVLAR.md).

## Ishga tushirish

```bash
# 1. Baza (Docker bo'lsa)
docker compose up -d

# 2. Server
cd server
cp .env.example .env        # DB_PASSWORD va JWT_SECRET ni to'ldiring
npm install
npm run migration:run
# birinchi adminni yaratish (ADMIN_EMAIL, ADMIN_PASSWORD (12+ belgi), ADMIN_FULL_NAME .env ga qo'shing)
node scripts/create-admin.mjs
npm run start:dev           # http://localhost:4000/api  (Swagger: /api/docs)

# 3. Client
cd ../client
npm install
npm run dev                 # http://localhost:5173
```

Umumiy kirish: `http://127.0.0.1.nip.io:5173/login`. Mahalliy loginni `localhost` yoki `teacher/superadmin/manager/qabul.127.0.0.1.nip.io` orqali ochsangiz ham, tizim yagona kirish manziliga yo‘naltiradi. Muvaffaqiyatli login hisob roliga qarab `superadmin.` (superadmin, examiner, savol tuzuvchi) yoki `manager.` (menejer) yoki `teacher.` (o‘qituvchi) subdomeniga o‘tadi. Eski `qabul.` subdomeni admin kabinetidagi «Imtihon» sahifasiga yo‘naltiradi. Umumiy qabul paroli (`QABUL_USERNAME`) endi ishlatilmaydi. Eski `/admin/login`, `/teacher/login` va `/qabul/login` manzillari umumiy login sahifasiga olib boradi.

Production’da `VITE_ADMIN_URL`, `VITE_TEACHER_URL` va `VITE_QABUL_URL` qiymatlariga tegishli panel originlarini, `VITE_AUTH_COOKIE_DOMAIN` qiymatiga umumiy cookie domenini (masalan, `.example.com`) kiriting. API boshqa hostda bo‘lsa `VITE_API_URL` ni, backend’da esa `CORS_ORIGIN` ni frontend originlariga moslang.

## Yangi imkoniyatlar

- Kurslar serverdan olinadi (server o'chiq bo'lsa, tayyor ro'yxat ko'rsatiladi), yo'nalish tablari va qidiruv.
- Dars jadvali: admin panelda qo'shiladi, saytda "Dars jadvali" bo'limida ko'rinadi (`/api/schedules`).
- Arizalar sahifasida holat filtri, qidiruv va CSV eksport.
- Server: ariza va login uchun so'rovlar cheklovi, takroriy arizadan himoya, telefon tekshiruvi, xavfsizlik sarlavhalari.
- Production'da Swagger o'chiq (kerak bo'lsa `SWAGGER_ENABLED=true`). Nginx/proxy orqasida `TRUST_PROXY=1` qo'ying.

## Rollar va LMS oqimi

Panelga `/login` orqali kiriladi, menyu rolga qarab o'zgaradi. Xodimlarni admin **Foydalanuvchilar** bo'limida yaratadi (birinchi adminni `create-admin.mjs` yaratadi).

| Rol | Imkoniyat |
|---|---|
| `superadmin` | Hammasi (direktor): dashboard, hisobotlar, moliya, foydalanuvchilar, akademik (kurslar, jadval, o'qituvchilar, test savollari), arizalar, qabul, imtihon, guruhlar, sinflar |
| `manager` | Qabul (o'quvchini ro'yxatdan o'tkazish, natijalarni ko'rish), guruhlar va sinflar, o'quvchi to'lovlarini qabul qilish, kitob buyurtmalari |
| `examiner` | Imtihon: navbat, testni ochish, natijalar |
| `publisher` | Nashriyot/tipografiya: kitob buyurtmalarini qabul qilish, narx kiritish, bosish/tayyor/yetkazish holatlari (admin paneldagi "Buyurtmalar"); kirgach shu bo'limga tushadi, nashriyot portali (`publisher.`) havola orqali ochiladi |
| `warehouse` | Ombor mudiri (`warehouse.`): filiallar so'rovini qabul qiladi, omborda borini yuboradi, yetmaganini tipografiyaga buyurtma qiladi, filiallardan to'lovni "to'landi" qiladi. Batafsil: [docs/bookflow.md](docs/bookflow.md) |
| `branch` | Filial kitob buyurtmachisi (`branch.`): ombor mudiridan kitob so'raydi, qabul qiladi, filialdagi qoldiq va to'lov muddatlarini ko'radi. Batafsil: [docs/bookflow.md](docs/bookflow.md) |
| `teacher` | O'qituvchi paneli (`teacher.`) va Telegram ilovasi: guruhlar, jurnal, dars rejasi, uyga vazifa (PDF dan AI bilan), natijalar (KPI), tadbirlar, xabarlar. Admin "O'qituvchilar" bo'limidan yaratiladi |
| `accountant` | Buxgalter (`/accountant`): bugungi holat, to'lovlar, qarzdorlar, xarajatlar, oylik xulosa va Excel hisobot |
| `yurist` | Yuridik bo'lim (`yurist.`): qarzdorlik bo'yicha shikoyatlar va undirish |
| `author` | Savol tuzuvchi (`author.`): imtihon varaqlari, qabul va psixologik savollar; PDF dan AI bilan qoralama yuklash |
| `tablet` | Imtihon planshetining akkaunti (faqat planshet paneli) |
| `student` | O'quvchi Telegram ilovasi: vazifalar, baholar, do'kon (coin), profil. Kodi va paroli bilan kiradi (`node scripts/set-student-codes.mjs --random`: har biriga alohida parol) |

Oqim: menejer o'quvchini yozadi (`waiting`) → ma'lumotlari menejerda ham, «Imtihon» bo'limida ham ko'rinadi va **«Testni boshlash»** tugmasi chiqadi → examiner yoki menejer o'z kabinetida testni ochib beradi (`testing`), o'quvchi shu qurilmada javob beradi, javoblarni **server tekshiradi** va natija bilan darajani o'quvchi ma'lumotlariga qo'shadi (`tested`) → menejer darajaga mos guruhga biriktiradi (`grouped`). Bir nechta fani bor o'quvchi har fan uchun qayta navbatga qo'yiladi; barcha fanlar topshirilgach `tested` bo'ladi.
Vazifalar va bildirishnomalar: admin (direktor) xodimga (menejer, examiner, nashriyot) bosqichlarga bo'lingan vazifa beradi (`POST /tasks`, `steps: [{title}]`, ixtiyoriy `dueDate`). Bosqichlar ketma-ket bajariladi (`PATCH /tasks/:id/steps/:stepId/complete`, faqat vazifa egasi). Vazifa berilganda xodimga, bosqich bajarilganda direktorga bildirishnoma yoziladi (`GET /my-notifications`, `PATCH /my-notifications/:id/read`, `POST /my-notifications/read-all`). Panelda: «Vazifalar» sahifasi va yuqoridagi qo'ng'iroq (30 soniyada yangilanadi); examiner va nashriyot kabinetlarida ham qo'ng'iroq bor. Jadvallar: `tasks`, `task_steps`, `user_notifications`.
Ro'yxatlar (o'quvchilar, guruhlar, to'lovlar, xarajatlar, qarzdorlar, kitoblar, buyurtmalar, foydalanuvchilar, test savollari, arizalar): qidiruv, filtr va sahifalash **serverda** bajariladi. `?page=1&pageSize=20` (pageSize ≤ 100) berilsa javob `{ items, total, page, pageSize }` bo'ladi; `page` berilmasa eski massiv javobi saqlanadi (boshqa ekranlar buzilmaydi). Qidiruv `?q=`, filtrlar endpointga qarab (`status`, `grade`, `subject`, `method`, `groupId`, `level`, `active`, `payment`, `role` …). To'lovlar va xarajatlarda javobga `totalAmount`, qarzdorlarda `totals` qo'shiladi. Sinflar ro'yxati kichik bo'lgani uchun brauzerda sahifalanadi.
Kitob bo'limi: admin/menejer katalogga kitob qo'shadi (narx, turkum bilan) va tipografiyaga buyurtma beradi (`new`, ixtiyoriy filial va mijoz bilan; katalog narxi buyurtmada qayd etiladi) → nashriyot qabul qiladi (`accepted`), narx kiritadi, `printing` → `ready` → `delivering` → `delivered`. Bekor qilish faqat `new`/`accepted` holatida, admin/menejer tomonidan. To'lovni admin/menejer kiritadi (to'lanmagan / qisman / to'langan). Har bir holat o'zgarishi tarixda saqlanadi.

Nashriyot portali (`publisher.`, `/publisher`) haqiqiy API ga ulangan (`/publisher/*`, faqat `publisher` va `admin`): buyurtmalar (5 bosqich, bir pog'ona oldinga yoki qaytarish/undo; "tayyorlanmoqda" = qabul + bosish), kitoblar katalogi (admin paneldagi "Kitoblar" bilan bitta jadval, muqova rasmi bilan) va filiallar kesimidagi hisob-kitob. Portaldan kiritilgan to'lov filialning eng eski to'lanmagan buyurtmalariga taqsimlanadi; admin/menejer kiritgan to'lov ham shu jurnalda ko'rinadi (to'lovni kamaytirib bo'lmaydi). Bekor qilingan buyurtmalar portalda ko'rinmaydi. Portal ma'lumotni har 30 soniyada yangilaydi. `client/publisher-preview.html` esa namunaviy (mock) ma'lumot bilan ishlashda davom etadi.
Moliya: o'quvchi to'lovlari (admin, menejer), xarajatlar va oylik xulosa (faqat admin). Xulosa: tushum − xarajat − kitob buyurtmalariga to'langan summa.
Test savollari bazada (`exam_questions`), admin Akademik → "Test savollari" bo'limida tahrirlaydi. Test uchun har fanning har darajasida kamida 10 ta faol savol kerak; test shu savollardan tasodifiy 30 ta tuzadi.
Hisobotlar: davr bo'yicha qabul, imtihon, guruh, kitob va moliya ko'rsatkichlari (CSV yuklab olish bor). Sozlamalar: markaz ma'lumotlari, guruh uchun standart sig'im, o'z parolini almashtirish.
Migratsiya: `npm run migration:run` (u avval `nest build` qiladi).

Moliya → "Qarzdorlar": har bir faol guruhga oylik narx belgilanadi (Guruhlar sahifasida narx ustuniga bosing). Qarz = narx × guruhga qo'shilgan oydan hozirgi oygacha oylar soni − o'quvchining to'lovlari. Narxi 0 bo'lgan guruhlar hisoblanmaydi. Migratsiya: `npm run migration:run`.

SMS eslatmalar: Qarzdorlar yorlig'ida tanlangan (yoki hammasiga) ota-onaga to'lov eslatmasi yuboriladi; bir o'quvchiga 3 kun ichida qayta yuborilmaydi, barcha urinishlar `notifications` jadvaliga yoziladi. Standart provayder `log` (haqiqatan jo'natmaydi). Eskiz uchun `SMS_PROVIDER=eskiz`, `ESKIZ_EMAIL`, `ESKIZ_PASSWORD` (Eskiz integratsiyasi haqiqiy hisob bilan hali sinalmagan).



## Telegram bot va mini-ilovalar

Bot tokenini [@BotFather](https://t.me/BotFather) dan oling va serverga bering: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBAPP_URL` (HTTPS majburiy, masalan `https://<domen>/telegram/teacher`). Bot long polling bilan ishlaydi, shuning uchun serverdan Telegramga chiquvchi internet kerak va bot **bitta server nusxasida** ishlashi kerak. Mini-ilovalar: `/telegram` (kirish), `/telegram/teacher`, `/telegram/student`. Bu sozlamalar bo'sh bo'lsa bot o'chiq turadi, qolgan tizim ishlayveradi.

## AI imkoniyatlari (ixtiyoriy)

`DEEPSEEK_API_KEY` bo'lsa: qabulda suhbat matnidan anketa to'ldirish, savol tuzuvchida PDF dan savollar (qoralama, tasdiqlash bilan), o'qituvchida uyga vazifa PDF idan matn. Kalit bo'lmasa bu funksiyalar o'chiq. Ma'lumotlar tashqi xizmatga yuborilishi haqida: [docs/CHEKLOVLAR.md](docs/CHEKLOVLAR.md).

## Testlar

```bash
cd server
npm test            # unit testlar (baza kerak emas): ball hisoblash, guard, kitob oqimi, yordamchilar
npm run test:e2e    # ishlayotgan server + baza kerak: rol huquqlari va kitob buyurtmasi oqimi
```

`test:e2e` vaqtinchalik `e2e-*@test.local` foydalanuvchilari va `E2E ` yozuvlarini yaratib, oxirida o'chiradi. U `.env` dagi bazadan foydalanadi, productionga qarshi ishlatmang. GitHub Actions (`.github/workflows/ci.yml`) har push va PR da tsc, unit testlar, server/client build va client lint ni ishga tushiradi.

## Demo ma'lumotlar (faqat development)

```bash
cd server
node scripts/seed-demo.mjs           # o'quvchilar, guruhlar, moliya, kitoblar, o'qituvchi jurnali (qayta ishga tushirsa ham dublikat yaratmaydi)
node scripts/seed-demo.mjs --reset   # avval demo ma'lumotni o'chirib, qaytadan yaratadi
node scripts/seed-demo.mjs --clean   # faqat demo ma'lumotni o'chiradi
```

Demo akkauntlar paroli ma'lum (`Demo12345!`), shuning uchun `NODE_ENV=production` da skript ishlashdan bosh tortadi.

## Xavfsizlik va production ro'yxati

- `JWT_SECRET` ni o'zingiz yarating (kamida 32 belgi): `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. Server zaif yoki ilgari ochiq e'lon qilingan kalit bilan ishga tushmaydi (productionda) yoki ogohlantiradi (developmentda). Kalit almashsa, hamma sessiyalar tugaydi.
- Birinchi adminni `node scripts/create-admin.mjs` bilan yarating (`ADMIN_EMAIL`, `ADMIN_PASSWORD` 12+ belgi).
- Nashriyot akkaunti migratsiyada yaratiladi: productionda `PUBLISHER_PASSWORD` majburiy; namunaviy parol faqat `NODE_ENV=development` da ishlatiladi. Parolni almashtirish: `EMAIL=nashriyot@gmail.com NEW_PASSWORD='...' node scripts/set-password.mjs` (12+ belgi).
- `CORS_ORIGIN` ga production domenlarini yozing; `SWAGGER_ENABLED=false`; proxy ortida bo'lsa `TRUST_PROXY` ni sozlang.
- `node clear-courses.mjs` barcha kurslarni o'chiradi, shu sabab faqat `--yes` bilan ishlaydi.

Production'ga joylash (Docker, nginx, migratsiya, zaxira): [docs/DEPLOY.md](docs/DEPLOY.md). Server ishlayotganini `GET /api/health` tekshiradi.

## Muhim

`.env` fayllarini hech qachon Git yoki zip'ga qo'shmang.
