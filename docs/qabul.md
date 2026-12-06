# Qabul: CEFR testi, psixologik so'rovnoma

Frontend: `client/src/qabul/`. Hozir yangi qismlar `localStorage`dagi namuna (mock) bilan ishlaydi: [qabulStore.ts](../client/src/qabul/qabulStore.ts).
Backend tayyor bo'lgach faqat shu fayl API chaqiruvlariga almashtiriladi. Oddiy daraja testi (`/students/exam/queue`, `/start`, `/test`, `/tests`) avvalgidek serverda ishlaydi.

## Oqim

1. **Menejer** o'quvchini ro'yxatdan o'tkazadi. Fan "Ingliz tili" yoki "IELTS" bo'lsa, ixtiyoriy **CEFR darajasi** (A1–C2) belgilanadi: o'quvchi o'zini shu darajada desa.
2. **Examiner** panelida (`/exam`) "Testni boshlash" bosadi. Rejim avtomatik:
   - CEFR belgilangan va fan ingliz tili/IELTS → `cefr` (listening + reading skill testlari);
   - aks holda → `placement` (oddiy daraja testi, mavjud server oqimi).
3. Test examiner/menejer kabinetida **to'liq ekranli oynada** ochiladi (o'quvchi markaz kompyuterida yechadi). Planshetlar butunlay olib tashlangan.
4. Test tugagach shu oynada **qisqa psixologik so'rovnoma** (8 savol). Natija **faqat saqlanadi** (ball hisoblanmaydi).
5. "Rahmat" ekranidan so'ng oyna yopiladi, o'quvchi natijalar ro'yxatiga o'tadi.

## Backend yozadigan narsalar

| Nima | Taklif |
|---|---|
| Qulay dars vaqti | `students.preferred_times text[]` (menejer formasida belgilanadi: ertalab / tushdan keyin / kechqurun / dam olish kunlari). Hozir mockda (`schedule`). Guruhga biriktirishda menejerga ko'rsatilsin. |
| CEFR da'vosi | `students.claimed_cefr` (`A1`..`C2`, null). `POST /students` va `GET /students/exam/queue` qaytarsin (`claimedCefr`). |
| CEFR test savollari | `GET /exam/cefr-test?studentId=` → `{ skill: 'listening' \| 'reading', text, audioUrl?, questions: [{prompt, choices}] }[]`. **To'g'ri javob klientga yuborilmasin**, server tekshirsin (hozir namuna `skillBank.ts`da, javoblari bilan). |
| CEFR natija | `POST /students/:id/cefr-result { skills: [{skill, answers}] }` → `{ skills: [{skill, correct, total}], confirmed }`. Qoida: ikkala skill 60%+ bo'lsa da'vo qilingan daraja tasdiqlanadi (o'zgartirish mumkin). |
| Psixotest | `POST /students/:id/survey { answers: { [questionId]: optionIndex } }`; savollar `psychQuestions.ts`da (keyin bazaga ko'chirish mumkin). Faqat menejer/admin ko'radi. |

## Hozircha yo'q

- Writing va speaking skill'lari (examiner qo'lda baholashi kerak).
- Listening uchun haqiqiy audio: hozir matn brauzer ovozi bilan o'qiladi (`audioUrl` bo'lsa u ishlatiladi).
- Psixotest natijasini ko'rsatish: examiner panelida faqat "topshirgan" belgisi; menejerning o'quvchi kartasida ko'rsatish keyin.
- Dizayn: mavjud `exam-test.css` va `examiner-panel.css` klasslari ishlatilgan, yakuniy dizayn keyin.
