# Today Ta'lim - server

NestJS 12 + TypeORM + PostgreSQL. Ishga tushirish, rollar va xavfsizlik ro'yxati asosiy [README](../README.md) da.

```bash
npm run start:dev        # watch rejimi
npm run build            # dist/ ga yig'ish
npm run migration:run    # migratsiyalar (avval build qiladi)
npm test                 # vitest
```

Skriptlar (`scripts/`): `create-admin.mjs`, `set-password.mjs`, `seed-demo.mjs`. Sozlamalar namunasi: `.env.example`.
