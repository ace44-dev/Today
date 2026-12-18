# Production'ga joylash

Arxitektura: `web` (nginx: SPA + `/api` proksi) → `server` (NestJS) → `postgres`. Hammasi
`docker-compose.prod.yml` da. `web` faqat `127.0.0.1:8080` da ochiladi; HTTPS ni TLS terminator
(Caddy, Traefik, Cloudflare Tunnel yoki tashqi nginx) bajaradi va 8080 ga proksi qiladi.

> Sinovdan o'tgan: rasmlar build qilinib, bo'sh bazada 16 ta migratsiya qo'llanib, health, admin yaratish va
> login nginx orqali tekshirilgan (2026-12-02).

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

## 3. Birinchi admin

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec \
  -e ADMIN_EMAIL=admin@example.uz -e ADMIN_PASSWORD='kamida-12-belgi' -e ADMIN_FULL_NAME='Admin' \
  server node scripts/create-admin.mjs
```

Demo ma'lumot productionda yaratilmaydi (`seed-demo.mjs` rad etadi).

## 4. Domenlar va cookie

Panel subdomenlarda ishlaydi: `admin.`, `qabul.`, `teacher.`, `publisher.` (hammasi bitta `web` ga
yo'naltiriladi). Sessiya cookie'lari asosiy domenga yoziladi (`VITE_AUTH_COOKIE_DOMAIN`, bo'sh bo'lsa
domen avtomatik aniqlanadi) va HTTPS da `Secure` bo'ladi. `CORS_ORIGIN` ga barcha to'rt manzilni
vergul bilan yozing. HTTPS'ni TLS terminatorda majburiy qiling (HSTS ham o'sha yerda).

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
