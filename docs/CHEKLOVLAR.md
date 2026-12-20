# Ma'lum cheklovlar va topshirish shartlari

Bu hujjat dasturning hozirgi holatini ochiq aytadi, shunda o'rnatish va ishlatishda kutilmagan holat bo'lmaydi.

## Holat

- Dastur **«qanday bo'lsa shunday» (as-is)** topshiriladi: o'rnatish, oylik qo'llab-quvvatlash va bepul yangilanish **kirmaydi**.
- Hujjatlar: `README.md` (ishga tushirish, rollar), `docs/DEPLOY.md` (production), `docs/bookflow.md`, `docs/qabul.md`, `docs/uploads.md`.

## Yo'q narsalar

- **Onlayn to'lov tizimi (Payme, Click, Uzum va boshqalar) ulanmagan.** O'quvchi to'lovlari qo'lda kiritiladi (Moliya).
- **SMS yuborish** standart holatda o'chiq (`SMS_PROVIDER=log`, faqat jurnalga yoziladi). Eskiz ulash uchun `ESKIZ_*` sozlamalari kerak.
- **Avtomatik zaxira nusxa yo'q:** `docs/DEPLOY.md` dagi `pg_dump` buyrug'ini cron bilan o'zingiz ishga tushirasiz.

## Sinov va yuklama

- Server uchun 48 fayl, 276 avtomatik test bor (hisob-kitob, ruxsatlar, filial chegarasi). Interfeys (brauzer) testlari yo'q, ekranlar qo'lda tekshiriladi.
- Imtihon qulfi va kirish cheklovi xotirada turadi: server qayta ishga tushsa tozalanadi.
- **Katta yuklama (masalan 1 500+ o'quvchi, bir vaqtda ko'p foydalanuvchi) sinab ko'rilmagan.** Ishga tushirishdan oldin o'z ma'lumotingiz bilan sinab ko'ring.
- Login cheklovi (so'rovlar soni) xotirada saqlanadi: faqat **bitta server nusxasi** uchun to'g'ri ishlaydi. Bir nechta nusxa kerak bo'lsa, Redis kabi umumiy saqlash qo'shing.
- Telegram bot **bitta nusxada** ishlashi kerak (long polling). Ikkita server bir tokenni bir vaqtda tinglasa, xabarlar yo'qoladi.

## AI imkoniyatlari (DeepSeek)

- Anketani suhbatdan to'ldirish, PDF dan savollar va uyga vazifa matni **tashqi xizmat** (DeepSeek) orqali ishlaydi. Kalit sizniki bo'lishi kerak (`DEEPSEEK_API_KEY`); kalit yo'q bo'lsa AI funksiyalari o'chiq, qolgan hammasi ishlaydi.
- Anketa to'ldirishda o'quvchining ismi, telefoni va ota-ona ma'lumotlari tashqi xizmatga yuboriladi. Ko'pchilik o'quvchilar voyaga yetmaganlar, shuning uchun **rozilik matniga shu haqida jumla qo'shing**.
- PDF faqat **matnli** bo'lsa o'qiladi. Rasm yoki skaner qilingan PDF o'qilmaydi (tushunarli xato chiqadi).
- AI xato qilishi mumkin: PDF dan olingan savollar qoralama bo'lib tushadi va tekshirilmaguncha nashr qilinmaydi.

## Xavfsizlik (ishga tushirishdan oldin)

- Barcha kalitlarni o'zingiz yarating: `JWT_SECRET`, baza paroli, admin, nashriyot va imtihonchi parollari, Telegram bot tokeni, DeepSeek kaliti. Hech qachon `.env` ni Git yoki zip'ga qo'shmang.
- O'quvchilarga kod/parol berish: `node scripts/set-student-codes.mjs --random` (har o'quvchiga alohida tasodifiy parol; productionda avtomatik). `demo1234` parolli rejim faqat development uchun.
- Demo ma'lumot skripti (`scripts/seed-demo.mjs`) faqat development uchun, productionda ishlamaydi. Demo akkaunt parollari ochiq ma'lum, ularni productionda yaratmang.
- `CORS_ORIGIN`, `TRUST_PROXY` va HTTPS (TLS terminator) ni `docs/DEPLOY.md` bo'yicha sozlang.

## Interfeys

- Sana va oy nomlari ba'zi brauzerlarda (o'zbek tili ma'lumotlari bo'lmagan muhitda) ingliz yoki «M12» ko'rinishida chiqishi mumkin. Telegramdagi o'qituvchi ilovasida shu holat kuzatilgan.
- Telegram mini-ilovalar HTTPS manzilda ishlaydi (`TELEGRAM_WEBAPP_URL`).

## Litsenziya va mualliflik

- Manba kod mualliflari bilan kelishilgan shartlarda topshiriladi; shartnomada ko'rsatilgan tashkilot (va filiallari) uchun ishlatish huquqi beriladi. Qayta sotish taqiqlanadi.
- Dastur ichidagi rasm, shrift va ikonkalarning litsenziyalarini tarqatishdan oldin tekshiring.
