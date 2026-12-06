# Qabul: CEFR testi, planshetlar, psixologik so'rovnoma

Frontend: `client/src/qabul/`. Hozir yangi qismlar `localStorage`dagi namuna (mock) bilan ishlaydi: [qabulStore.ts](../client/src/qabul/qabulStore.ts).
Backend tayyor bo'lgach faqat shu fayl API chaqiruvlariga almashtiriladi. Oddiy daraja testi (`/students/exam/queue`, `/start`, `/test`, `/tests`) avvalgidek serverda ishlaydi.

## Oqim

1. **Menejer** o'quvchini ro'yxatdan o'tkazadi. Fan "Ingliz tili" yoki "IELTS" bo'lsa, ixtiyoriy **CEFR darajasi** (A1–C2) belgilanadi: o'quvchi o'zini shu darajada desa.
2. **Examiner** panelida (`/exam`) "Testni boshlash" bosadi. Rejim avtomatik:
   - CEFR belgilangan va fan ingliz tili/IELTS → `cefr` (listening + reading skill testlari);
   - aks holda → `placement` (oddiy daraja testi, mavjud server oqimi).
3. Test **tasodifiy bo'sh va yoniq planshetda** o'zi ochiladi (5 ta planshet). Bo'sh planshet bo'lmasa xato: "Bo'sh planshet yo'q".
4. Test tugagach o'sha planshetda **qisqa psixologik so'rovnoma** (8 savol). Natija **faqat saqlanadi** (ball hisoblanmaydi).
5. "Rahmat" ekrani 8 soniya, so'ng planshet kutish rejimiga qaytadi.

## Planshet paneli

Bitta umumiy `tablet` akkaunti bilan kiriladi; keyin `/tablet` sahifasida 5 ta planshetdan biri tanlanadi (`/tablet/1` … `/tablet/5`, `qabul.` subdomenida ham). **Holat serverda** (jadval `exam_tablets`, migratsiya `1798900000000`, modul `server/src/exam-tablets`):

| Endpoint | Kim | Vazifa |
|---|---|---|
| `GET /exam-tablets?deviceId=` | admin, manager, examiner, tablet | 5 ta planshet: `online`, `mine`, `assignment` |
| `POST /exam-tablets/:n/ping { deviceId }` | tablet, admin | Qurilma planshetni egallaydi/signal beradi; boshqa qurilma ishlatayotgan bo'lsa 409 |
| `POST /exam-tablets/:n/leave { deviceId }` | tablet, admin | Qurilma chiqib ketadi (planshet bo'shaydi) |
| `POST /exam-tablets/assign` | admin, manager, examiner | Testni tasodifiy bo'sh va yoniq planshetga biriktiradi (tranzaksiya, `SKIP LOCKED`); bo'sh yo'q → 409 |
| `PATCH /exam-tablets/:n/phase` | tablet, admin | `psych` → `done` (faqat oldinga) |
| `DELETE /exam-tablets/:n/assignment` | admin, manager, examiner, tablet | Planshetni bo'shatadi |

Qurilma `deviceId`ni `localStorage`da saqlaydi. Sahifa har 5 soniyada signal yuboradi; 15 soniya signal bo'lmasa planshet "o'chiq" va boshqa qurilma uchun bo'sh. Oddiy daraja testi uchun `tablet` roliga `GET /students/:id/test` va `POST /students/:id/tests` ruxsat etilgan.
**Bazada** (`student_intakes`, migratsiya `1799000000000`): `claimed_cefr` va `preferred_times` (menejer `POST /students` da yuboradi: `claimed_cefr`, `preferred_times`), `cefr_outcome` (`POST /students/:id/cefr-result { skills: [{skill, correct, total}] }` — ikkala skill 60%+ bo'lsa `confirmed`, serverda hisoblanadi), `psych_answers` + `psych_finished_at` (`POST /students/:id/survey { answers }`; javoblar faqat saqlanadi, API'da qaytarilmaydi). Planshet akkaunti bu ikki natijani faqat o'ziga biriktirilgan o'quvchi uchun yoza oladi. CEFR savollari va javoblar kaliti hali klientda (`skillBank.ts`), ball hisobini klient yuboradi.

## Backend yozadigan narsalar

| Nima | Taklif |
|---|---|
| CEFR test savollari | `GET /exam/cefr-test?studentId=` → `{ skill: 'listening' \| 'reading', text, audioUrl?, questions: [{prompt, choices}] }[]`. **To'g'ri javob klientga yuborilmasin**, server tekshirsin (hozir namuna `skillBank.ts`da, javoblari bilan). |

## Hozircha yo'q

- Writing va speaking skill'lari (examiner qo'lda baholashi kerak).
- Listening uchun haqiqiy audio: hozir matn brauzer ovozi bilan o'qiladi (`audioUrl` bo'lsa u ishlatiladi).
- Psixotest natijasini ko'rsatish: examiner panelida faqat "topshirgan" belgisi; menejerning o'quvchi kartasida ko'rsatish keyin.
- Dizayn: mavjud `exam-test.css` va `examiner-panel.css` klasslari ishlatilgan, yakuniy dizayn keyin.
