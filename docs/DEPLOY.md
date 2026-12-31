# Production'ga joylash

Arxitektura: `web` (nginx: SPA + `/api` proksi) → `server` (NestJS) → `postgres`. Hammasi
`docker-compose.prod.yml` da. `web` faqat `127.0.0.1:8080` da ochiladi; HTTPS ni TLS terminator
(Caddy, Traefik, Cloudflare Tunnel yoki tashqi nginx) bajaradi va 8080 ga proksi qiladi.

> Sinovdan o'tgan: rasmlar build qilinib, bo'sh bazada 111 ta migratsiya qo'llanib, health, admin yaratish va
> login nginx orqali tekshirilgan (2026-12-21).

## 0. Joylashdan oldin (majburiy)

1. **Maxfiy kalitlarni TOZA qurilmada yarating.** Ishlab chiqish kompyuteridagi eski `.env`/kalitlarga ishonmang. Serverning o'zida:
   `node scripts/gen-env.mjs` — `.env.production` ni tasodifiy `DB_PASSWORD`, `JWT_SECRET`, `PUBLISHER_PASSWORD`, `EXAMINER_PASSWORD` bilan yaratadi (ekranga chiqarmaydi, mavjud faylni almashtirmaydi).
2. Telegram, DeepSeek, Gemini, ElevenLabs, Eskiz kalitlarini provayder panelidan **qayta yarating** (eskilarini bekor qiling).
3. `CORS_ORIGIN`, `PUBLISHER_EMAIL`, `EXAMINER_EMAIL` ni qo'lda to'ldiring.
4. Kodni faqat ishonchli manbadan (`git clone`) oling; `npm audit --omit=dev` ni ishga tushiring.

## 1. Sozlash

```bash
cp .env.production.example .env.production
# DB_PASSWORD, JWT_SECRET (kamida 32 belgi tasodifiy), CORS_ORIGIN, PUBLISHER_PASSWORD ni to'ldiring
```

`server` quyidagilar bo'lmasa ishga tushmaydi: `JWT_SECRET` (32+ belgi, oshkor namuna emas),
`CORS_ORIGIN`, `DB_PASSWORD`.

## 2. Ishga tushirish

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml logs -f server
```

Server har ishga tushganda yangi migratsiyalarni avtomatik qo'llaydi (`npm run migration:run:prod`).
Yangilashdan oldin **har doim zaxira nusxa oling** (6-bo'lim): migratsiyalar jadvallarni o'zgartiradi.

## 2a. Filiallar

Tizim ko'p filialli. Filialni faqat superadmin yaratadi (Ro'yxatlar → Filiallar, yoki chap ustundagi «+» tugmasi). Har filial uchun alohida
menejer, moliyachi, imtihonchi, yurist va o'qituvchi hisoblari yarating: ular faqat o'z filialini ko'radi.
Superadmin chap ustundan filialni tanlaydi yoki «Hammasi»ni. Filialsiz hisoblar (superadmin, kitob bloki)
umumiy ishlaydi. Imtihon planshetlari bitta filialga biriktiriladi.

## 2b. Speaking (ovozli imtihon)

Speaking savolini AI ovozi o'qiydi, o'quvchi planshetda javobini mikrofonga gapirib yozadi, yozuv matnga o'girilib AI taklif ball beradi,
imtihonchi yozuvni tinglab ballni tasdiqlaydi. Hammasi ElevenLabs orqali.

- **Sozlash:** `.env.production` ga `ELEVENLABS_API_KEY` (elevenlabs.io → API keys; ruxsatlar: *Text to Speech* va *Speech to Text* — Access). `ELEVENLABS_VOICE_ID` ixtiyoriy
  (bo'sh bo'lsa "Alice", britaniya aksenti). Kalit bo'sh bo'lsa Speaking savoli audiosiz, matn bilan chiqadi va yozuv matnga o'girilmaydi.
- **HTTPS majburiy planshetlar uchun.** Brauzer mikrofonni faqat HTTPS (yoki `localhost`) da beradi. Planshetlar `https://qabul.<domen>` orqali
  kirsin; `http://192.168...` (lokal IP) bilan Speaking ishlamaydi.
- **Tarif:** ElevenLabs bepul tarifida API orqali faqat tayyor (premade) ovozlar ishlaydi va oylik kredit juda cheklangan. Haqiqiy o'quvchilar uchun pulli tarif oling.
  Savol audiosi har savol matni uchun bir marta yaratiladi (nashr paytida), asosiy sarf o'quvchi yozuvlarini matnga o'girishda.
- **Yozuvlar** ochiq `/uploads` ga emas, alohida yopiq hajmga (`today_talim_recordings`, `RECORDINGS_DIR=/data/recordings`) tushadi va faqat imtihonchi/superadmin
  API orqali tinglaydi. Bu hajmni ham zaxiralang (6-bo'lim faqat bazani oladi). Yozuvlar ElevenLabs'ga yuboriladi: o'quvchilarni (voyaga yetmaganlar bo'lsa ota-onalarni) xabardor qiling.
- nginx yozuv yuklashga 22 MB gacha ruxsat beradi (boshqa so'rovlarga 4 MB). TLS terminator (Caddy/Traefik/Cloudflare) ham shuncha hajmni o'tkazishi kerak
  (Cloudflare bepul tarifida 100 MB gacha, odatda muammo emas).

## 2c. AI (ixtiyoriy)

Anketa to'ldirish, PDF dan savollar va Speaking baholash uchun: `DEEPSEEK_API_KEY` (asosiy) va `GEMINI_API_KEY` (zaxira; Speaking audiosini ham baholaydi va savolni ovozlashtiradi).
Kalitlar bo'sh bo'lsa AI funksiyalari o'chiq turadi. Tartib: `AI_PROVIDERS=deepseek,gemini`. Gemini audio/ovoz sozlamalari `.env.production.example` da.

## 2d. HR yuz tekshiruvi (ixtiyoriy)

Xodim davomatidagi yuz tekshiruvi serverning o'zida ishlaydi (`onnxruntime-node`). Modellar (`yunet.onnx`, `sface.onnx`, OpenCV Zoo'dan) repoda yo'q: ularni serverda `/srv/today/server/models/face/` ga qo'ying (compose shu papkani konteynerga faqat o'qish uchun ulaydi), so'ng `docker compose ... up -d`. Modellar bo'lmasa yuz tekshiruvi "mavjud emas" deb ishlaydi, qolgan tizim ta'sirlanmaydi. Server rasmi Debian (`node:24-slim`) asosida: `onnxruntime-node` Alpine'da ishlamaydi.

## 3. Birinchi admin

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec \
  -e ADMIN_EMAIL=admin@example.uz -e ADMIN_PASSWORD='kamida-12-belgi' -e ADMIN_FULL_NAME='Admin' \
  server node scripts/create-admin.mjs
```

Demo ma'lumot productionda yaratilmaydi (`seed-demo.mjs` rad etadi).

## 4. Domenlar va cookie

Asosiy domen (`today.uz`) — bosh sahifa va yagona kirish. Kirgandan keyin foydalanuvchi o'z rolining subdomeniga o'tadi:
`superadmin.` (superadmin va boshqa panel xodimlari), `manager.`, `qabul.`, `teacher.`, `publisher.`, `examiner.`,
`warehouse.`, `branch.`, `yurist.`, `accountant.`, `support.`, `author.` — hammasi bitta `web` ga yo'naltiriladi.
Bosh rollar o'z manzilida: bosh menejer `boshmenejer.` (menejer paneli), bosh moliyachi `boshmoliya.` (moliya paneli).
Bu manzillar faqat client build'ida `VITE_HEAD_SUBDOMAINS=1` bo'lsa ishlatiladi: avval DNS'ga ikkala nomni qo'shing,
Caddy va `CORS_ORIGIN` ga yozing, keyin shu o'zgaruvchi bilan qayta build qiling. O'zgaruvchi bo'lmasa bosh rollar
eski `manager.` / `accountant.` manzilida ochilaveradi.
`admin.` subdomeni ishlatilmaydi. Sessiya cookie'lari asosiy domenga yoziladi (`VITE_AUTH_COOKIE_DOMAIN`, bo'sh bo'lsa
domen avtomatik aniqlanadi) va HTTPS da `Secure` bo'ladi. `CORS_ORIGIN` ga asosiy domen va ishlatiladigan barcha
subdomenlarni vergul bilan yozing. DNS'da asosiy domen va `*` (wildcard) A yozuvlarini qo'ying; Caddy'da hamma nomlar
uchun bitta blok yozing (wildcard sertifikat DNS-challenge talab qiladi, shuning uchun nomlarni alohida sanash ham mumkin). HTTPS'ni TLS terminatorda majburiy qiling (HSTS ham o'sha yerda).

## 5. Proksi va login cheklovi

Login cheklovi (8/daqiqa) xotirada, **bitta server nusxasi** uchun. Compose'da `TRUST_PROXY=2`
(TLS terminator + nginx) qo'yilgan: aks holda hamma foydalanuvchi bitta IP bo'lib ko'rinadi. Proksi
zanjiringiz boshqacha bo'lsa, shu sonni moslang. Server bir nechta nusxada ishlasa, cheklovni umumiy
saqlashga (Redis) o'tkazish kerak.

## 6. Zaxira nusxa va tiklash

```bash
# Zaxira
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  pg_dump -U today_admin today_talim | gzip > backup-$(date +%F).sql.gz

# Tiklash (bo'sh bazaga)
gunzip -c backup-2026-01-01.sql.gz | docker compose -f docker-compose.prod.yml --env-file .env.production \
  exec -T postgres psql -U today_admin today_talim
```

Zaxirani cron bilan kuniga kamida bir marta oling va boshqa joyda saqlang; tiklashni muntazam sinab turing.
Masalan, har kuni 03:00 da (serverning crontab'iga):

```
0 3 * * * cd /srv/today && docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres pg_dump -U today_admin today_talim | gzip > /srv/backups/today-$(date +\%F).sql.gz && find /srv/backups -name 'today-*.sql.gz' -mtime +14 -delete
```

## 7. Yangilash

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

## 8. Tekshiruv ro'yxati

- [ ] `https://<domen>/api/health` → `{"status":"ok"}`
- [ ] `/api/docs` → 404 (Swagger yopiq)
- [ ] Nashriyot akkauntining paroli almashtirilgan (`scripts/set-password.mjs`)
- [ ] Postgres porti tashqariga ochilmagan (prod compose'da ochilmaydi)
- [ ] Zaxira nusxa olinmoqda va tiklash sinab ko'rilgan
- [ ] `.env.production` Git'da yo'q; kalitlar toza qurilmada yaratilgan
- [ ] TLS terminatorda HSTS yoqilgan; `CORS_ORIGIN` da faqat haqiqiy domenlar
- [ ] Brauzer konsolida CSP (Report-Only) buzilishlari ko'rilgan, so'ng majburiy rejimga o'tkazilgan
