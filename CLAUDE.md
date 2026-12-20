# Today Ta'lim: qisqa ish qo'llanmasi

React+Vite `client/`, NestJS `server/`, Postgres (Docker `today-talim-db`). Javoblar o'zbekcha va qisqa. Commit/push faqat so'ralganda.

## Tekshiruv (oxirida bir marta, natijani qisqartirib)
- Klient: `cd client && npx tsc --noEmit -p tsconfig.app.json && npx eslint src && npm run build` (oddiy `tsc -p .` hech narsani tekshirmaydi)
- Server: `cd server && npx tsc --noEmit -p . && npx vitest run`
- Qayta ishga tushirish: `npx nest build`, so'ng `npm run start:prod` (4000). Dev migratsiya qo'lda: `npm run migration:run:prod`. Vite: `npx vite --host 0.0.0.0`.

## Token tejash (limit tez ketmasligi uchun)
- Katta faylni butunlay o'qima: avval Grep, keyin `offset/limit` bilan kerakli qismi. Natijani `| head`, `cut -c1-200` bilan kes.
- Skrinshot kichik bo'lsin (viewport, `fullPage` emas, JPEG `quality: 60`) va faqat o'zgargan ekranni ol. Bir xil ekranni qayta-qayta olma.
- Bir nechta mustaqil buyruqni bitta chaqiruvda yur. Subagent faqat foydalanuvchi so'rasa.
- Xotirada (`MEMORY.md`) bor narsani qayta tadqiq qilma. Uzun mavzu tugagach yangi chat boshlash arzonroq.
- Yaxshi-yomon fikr so'rasam qisqa tavsiya ber, hamma variantni sanama.

## Muhim qoidalar
- `server/.env` va `docs/*.local.md` (parollar) hech qachon chiqarilmaydi/commit qilinmaydi. `namuna-varaqlar/` ga tegma.
- Test hisoblar: `t.<rol>.<joy>@today.local` / `Test-<rol>-<joy>-2026`. Filial: `X-Filial` sarlavhasi.
- Azizbek ham shu repoga push qiladi: push oldin `git fetch`, migratsiya vaqt belgilari to'qnashmasin.
