# O'quvchi birinchi oydan keyin: ko'zdan chetda qoladigan holatlar
**Holat:** Qisman qurildi · **Sana:** 2026-12-15

Birinchi oy yo'li tayyor. Undan keyingi holatlar (o'quvchi kelmay qoldi, ketdi, guruh almashtirdi) hisobga olinmagan edi. Foydalanuvchi "avval kelmayotganlar va ketish sababi, 4-band (pul qaytarish) hozircha yo'q, qolganlari keyin" deb hal qildi.

## Qurildi
- **Ketma-ket kelmayotganlar** (menejer paneli, Davomat, uchinchi tab). Faqat davomat olingan darslar sanaladi, oxirgi darsdan boshlab. Kelgan yoki kechikkan dars ketma-ketlikni uzadi, jurnalda yozuvi yo'q o'quvchi ham kelgan deb olinadi. Chegara ekranda 2 dan 6 gacha tanlanadi (standart 3). Telefon raqamlari bosilganda qo'ng'iroq qilinadi. (`GET /attendance/streaks`, `AttendanceService.absenceStreaks`)
- **Guruhdan chiqarish sababi** (majburiy): narx, vaqt, boshqa markaz, maqsadga erishdi, qiziqishi yo'qoldi, boshqa guruhga o'tadi, boshqa. Izoh ixtiyoriy. Jadval `group_departures` (migratsiya `1802900000000`). Guruhlar sahifasida "Ketganlar" tugmasi sabablar bo'yicha sonlarni va ro'yxatni ko'rsatadi. (`DELETE /groups/:id/members/:studentId` tanasi `{reason, note}`, `GET /groups/departures?days=`)

## Keyin (foydalanuvchi bilan kelishilgan tartibda, hali qurilmagan)
1. **Guruh almashtirish.** Hozir chiqarib qayta qo'shiladi: ikkinchi guruhda yangi login/parol yaratiladi, tarix uziladi.
2. **Muzlatish** (kasal, safar): o'quvchi ketmaydi, lekin qatnashmaydi, qarz hisoblanmasligi kerak.
3. **Keyingi oy to'lovi muddati va eslatma.** Ikkinchi oydan boshlab qachon va kimga eslatiladi.

## Hozircha qilinmaydi
- **Ketganda pul qaytarish yoki hisob-kitob** (foydalanuvchi qarori, 2026-12-15).

## Ochiq
- Ketma-ket kelmayotgan o'quvchi bilan bog'langanini belgilash (hozir ro'yxat o'quvchi kelguncha turadi).
- Ketish sababi o'quvchi kartasida ham ko'rinsinmi (hozir faqat Guruhlar sahifasida).

## Qo'lda sinov ma'lumotlari
Kichik to'plam, hammasi nomida "Test · " bor. Skript qayta ishga tushsa, eski Test ma'lumotni o'chirib yangidan yaratadi; darslar sanasi bugundan hisoblanadi.
- Yaratish: `docker exec -i today-talim-db psql -U today_admin -d today_talim < server/scripts/test-scenarios.sql`
- O'chirish: `docker exec -i today-talim-db psql -U today_admin -d today_talim < server/scripts/test-scenarios-clean.sql`
- Tarkibi: guruh "Test · Matematika" (5 o'quvchi, 7 ta o'tgan dars): Ali (oxirgi 3 dars kelmagan), Vali (5 dars, telefon yo'q), Gulnora (orada kelgan), Madina (oxirgisida kechikkan), Sardor (doim kelgan). Guruh "Test · IELTS" (2 o'quvchi). Ketgan 2 o'quvchi (narx, vaqt sababi bilan).
- Eslatma: sinov o'quvchilarida birinchi oy summasi kiritilmagan, shuning uchun moliyachining "Birinchi oy" ro'yxatida ham ko'rinadi.
