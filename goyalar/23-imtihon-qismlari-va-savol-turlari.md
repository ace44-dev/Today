# Imtihon qismlari (Part) va savol turlari

**Sana:** 2026-12-15. **Holat:** 1–4-bosqichlar qurildi, qolgani rejada.

## Maqsad
Hamma imtihonlar markazda kompyuter yoki planshetda online o'tadi. Muallif IELTS, CEFR va boshqa fanlar varag'ini real imtihon tuzilishida yozadi.

## Qaror: Part = mavjud "bo'lim"
Yangi jadval ochilmadi. `exam_sections` allaqachon o'z audiosi, matni, ko'rsatmasi va savollariga ega, shuning uchun IELTS "Listening Part 2" yoki "Reading Passage 3" bitta bo'lim bo'ladi. Skill (listening, reading, writing, speaking) bo'limlarni guruhlaydi, nomda tartib raqami turadi.
Davomiylik qism ichida emas, varaqning umumiy davomiyligida turadi (runner faqat umumiy vaqtni ishlatadi).

## Qaror: har savol turi alohida
Inputlar bitta umumiy komponentga yig'ilmaydi. Har tur uchun uch joy birga yoziladi: muharrir (muallif), imtihon oynasi (o'quvchi), tekshirish (server). Umumiy faqat kichik bo'laklar: rasm, audio, formula tugmalari, ball.

## Tuzilishlar (umumiy bilimdan, CEFR ni rasmiy namunadan tekshirish kerak)
- **IELTS:** Listening 4 qism (40 savol), Reading 3 matn (40), Writing Task 1 (grafik, 150+ so'z) va Task 2 (insho, 250+), Speaking 3 qism.
- **CEFR milliy:** Listening 6 qism (~35), Reading 5 qism (~35), Writing xat va insho, Speaking 3 qism.

## Bosqichlar
1. **Qurildi.** Shablon fan bo'yicha qismlarni yaratadi (IELTS 12 qism, Ingliz tili/CEFR 16 qism), "Listening Part", "Reading Passage", "Writing Task", "Speaking Part" tugmalari raqamlangan qism qo'shadi. Writing va Speaking uchun formula paneli yo'q, nomlar va izohlar fanga mos.
2. **Qurildi.** Savol turlari `author/kinds/` da alohida fayllarda (Mcq, Multi, Short, umumiy OptionList). Yangi tur faqat bitta: `multi` (bir nechta to'g'ri variant, javob `answer` da "0,2", hammasini topsagina ball, migratsiya `1803000000000`). Qolganlari mavjud turlarning imkoniyati: True/False/Not Given va Yes/No/Not Given tayyor to'plam (variantli savol), moslashtirish ("bu variantlarni bo'limdagi hamma savolga qo'llash", har savolda o'z harfi), bo'sh joyni to'ldirish (savolda `___`, javobda muqobillar `color|colour`; "/" kasr uchun band). Imtihon oynasi (`PaperTestRunner`) va tekshirish (`isCorrect` in `exam-event-logic.ts`) yangilandi.
3. **Qurildi.** Listening imtihonda: har Listening qismida audio pleyer (`ListeningPlayer`), audio bir marta eshittiriladi, to'xtatib va orqaga qaytarib bo'lmaydi; joy qurilmada saqlanadi (sahifa yangilansa to'xtagan joydan davom etadi, tugagani qayta boshlanmaydi). Audiosi bor Listening varaqlarni guruhga tayinlash ochildi (`unsupportedReason`: audiosiz rad etiladi), snapshotda `audioUrl` qotiriladi.
4. **Qurildi.** Writing imtihonda: ochiq (`open`) savol planshetda yozuv maydoni (`PaperTestRunner`, 8000 belgigacha, so'z hisoblagich bilan) bo'lib chiqadi. Avtomatik baholanmaydi: javob `needs_grading` bilan belgilanadi, imtihonchi (yoki superadmin) imtihon sahifasida "Baholash" oynasida har topshiriqqa butun ball qo'yadi (0 dan topshiriq balligacha), ball `manual_scores` da saqlanadi va jami ball = avtomatik + qo'lda. Qayta baholash mumkin. Imtihonlar ro'yxatida baholanmagan ishlar soni ko'rinadi. Migratsiya `1803100000000` (`manual_scores`, `needs_grading`). Server javobni 8000 belgidan oshirmay saqlaydi (jimgina qirqadi).
5. **Speaking:** ovoz yozish va AI baholash (alohida katta ish).
6. Turk tili va Geografiya uchun format va sahifa.

## Hozirgi cheklov
Speaking bo'limli varaqni guruhga tayinlab bo'lmaydi (`unsupportedReason`), 5-bosqichdan keyin ochiladi. Writing uchun minimal so'z soni sozlamasi va AI baholash hali yo'q: ballni imtihonchi o'zi qo'yadi.
