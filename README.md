# Today Ta'lim Markazi

React + Tailwind (client) va NestJS + PostgreSQL (server) asosidagi o'quv markazi sayti va admin paneli.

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

Admin panel: `/admin/login`

## Yangi imkoniyatlar

- Kurslar serverdan olinadi (server o'chiq bo'lsa, tayyor ro'yxat ko'rsatiladi), yo'nalish tablari va qidiruv.
- Dars jadvali: admin panelda qo'shiladi, saytda "Dars jadvali" bo'limida ko'rinadi (`/api/schedules`).
- Arizalar sahifasida holat filtri, qidiruv va CSV eksport.
- Server: ariza va login uchun so'rovlar cheklovi, takroriy arizadan himoya, telefon tekshiruvi, xavfsizlik sarlavhalari.
- Production'da Swagger o'chiq (kerak bo'lsa `SWAGGER_ENABLED=true`). Nginx/proxy orqasida `TRUST_PROXY=1` qo'ying.

## Muhim

`.env` fayllarini hech qachon Git yoki zip'ga qo'shmang.
