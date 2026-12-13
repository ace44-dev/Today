# Qabul bloki: menejer → imtihonchi (imtihon turlari)
**Holat:** Jarayonda (1-bosqich bajarildi) · **Sana:** 2026-12-13 · Blok: [12](12-bloklar-arxitekturasi.md)

## Oqim va egalik
Menejer anketani to'ldiradi (`student_intakes`) → imtihonchi imtihonga qo'yadi → natija chiqadi → moliyachi kurs narxlarini tanishtiradi → menejer guruhga biriktiradi (`status = grouped`).
- **Menejer → imtihonchi:** anketa (faqat o'qiydi): ism, sinf, kurslar, qulay vaqt. Imtihon fanlari kurslardan avtomatik (`examSubjectsOf`).
- **Imtihonchi → menejer/moliyachi:** natija `test_results` (fan, ball, jami, `reached_level` 1–4, vaqt), so'rovnoma (psix) topshirilgani.
- **Imtihonni faqat imtihonchi boshlaydi/bekor qiladi** (+superadmin). Menejer navbatni ko'radi, boshlay olmaydi (server rollari `start`, `cancel-test`, `tablets/assign`).

## Qarorlar (foydalanuvchi)
- Imtihon turi **kursdan avtomatik**: CEFR yoki IELTS kursi → skill testi (listening/reading/writing); boshqa kurslar → oddiy test (`examKindOf`, `students/courses.ts`).
- Oddiy test: **3 bosqich × 15 savol** (jami 45). Bosqichdan o'tish: kamida 12/15 (ko'pi bilan 3 xato). `reached_level` shkalasi 1–4 saqlanadi (4 = hamma bosqichdan o'tdi). Bosqichda 15 dan <6 to'g'ri bo'lsa test to'xtaydi (avvalgi 10 dan 4 ga mos; imtihonchi 5 yoki 6 tanlaydi). Vaqt standarti 45 daqiqa. *(15 uchun chegaralar mening taxminim, foydalanuvchi tasdig'i kutilmoqda.)*
- Skill testi savollari **muallif paneli** (imtihon varaqlari: listening audio, reading, writing) dan olinadi; writing'ni imtihonchi qo'lda baholaydi.

## Bajarildi (1-bosqich)
`exam-scoring.ts` 3×15, `exam.service.ts` (`buildTest`, tayyorlik), savol DTO daraja 1–3, `DEFAULT_MIN_CORRECT=6`, imtihon rollari, `examKind` navbatda, planshet testi/savollar sahifasi/imtihonchi tanlovlari 15 ga moslandi, testlar.

## DIQQAT: savol banki yetmaydi
Har fanda har bosqichda 15 ta faol savol kerak. Hozir har fanda 9–10 ta (Ingliz tili va Matematikadagi 4-daraja ishlatilmaydi). Taxminan **181 ta savol** yetishmaydi. Yetarli bo'lmaguncha `startExam` "Bu fan uchun test savollari yetarli emas" deydi, ya'ni imtihon boshlanmaydi. Joriy holat: Savollar sahifasida har bosqich `10/15` ko'rinishida.

## Qoldi
1. Savol bankini to'ldirish (fanlar bo'yicha +5 ta har bosqichga).
2. **Skill testi** (CEFR/IELTS): varaqni tanlash, planshet runner (listening audio, reading, writing), writing'ni imtihonchi baholashi, natijani `test_results` ga yozish. Hozir `examKind='skills'` o'quvchiga oddiy test ochiladi (fallback). Eski mock `SKILL_BANK` va `/cefr-result` olib tashlanadi.
3. Holat maydonlari: `status` (waiting→testing→tested→grouped) va `exam_status` (joriy test: waiting/in_progress/completed) alohida; bazada 1 ta nomuvofiq yozuv (`tested/waiting`). Bitta holat mashinasiga keltirish.
4. Eskirgan ustunlar: `goal`, `consent`, `medium`, `claimed_cefr`, `phone2`; `intake/extract` endpointi.
5. Moliyachi qadami va guruhga biriktirish (ochiq savol: kim biriktiradi; hozir `group-suggestions` menejerda).
