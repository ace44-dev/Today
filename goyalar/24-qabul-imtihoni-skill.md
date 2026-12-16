# Qabul imtihoni: oddiy test va CEFR/IELTS skill varağı

**Sana:** 2026-12-17. **Holat:** qurildi, brauzerda sinaldi (haqiqiy abituriyent bilan emas).

## Qaror
- **Qabul savol banki** (`exam_questions`) faqat kurslar katalogidagi fanlar uçun. Katalogda yöq fan (Fizika, Geografiya) olib tashlandi; savol qöşilganda fan katalogdan tekşiriladi.
- Oddiy kurslar (General English, Speaking, maktab fanlari): 3 bosqiç × 15 savol, bankdan tasodifiy.
- **CEFR va IELTS kursi:** bankdan emas, **qabul varağı** (format `entrance`): Listening, Reading, Writing. Speaking keyin.
- Qabul varağı guruhga berilmaydi (`createEvent` rad etadi). Imtihonçi uni abituriyentga bevosita beradi.

## Qanday ishlaydi
1. Muallif IELTS yoki Ingliz tili sahifasida «Qabul varağı (skill testi)» shablonidan varaq yaratadi va naşr qiladi.
2. Imtihonçi navbatda skill kursi öquvçisini kördi (CEFR/IELTS), varaq nomi qatorda; «Testni boşlaş» → `POST /exam-events/entrance`.
3. Server şu kunning şu varağı uçun guruhsiz imtihon (`exam_events.entrance = true`, `group_id` NULL) topadi yoki yaratadi, abituriyentni qöşadi va böş planşetga qöyadi.
4. Topşirgaç: yozma qism yöq bölsa darrov, bölsa imtihonçi baholagaç natija `student_intakes.test_results` ga yoziladi (`kind: 'skills'`, foiz va skill bo'yicha ball), öquvçi «tested» bölib suhbat navbatiga tüşadi.
5. Daraja foizdan: <35% → 1, <60% → 2, <80% → 3, undan yuqori → 4.

## Eslatma
- Abituriyentda qabul vaqtida hali TD kod yöq, shuning uçun planşetda kod bilan kirish faqat guruh imtihonlarida ishlaydi; qabulda imtihonçi qöyadi.
- Migratsiya `1804000000000-EntranceExamEvents`.
- Qolgan: Speaking, darajaning chegaralari (35/60/80) rasmiy talabga qarab sozlanadi, CEFR qism sonlari rasmiy namunadan tekşirilsin.
