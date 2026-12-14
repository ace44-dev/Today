# Guruh imtihoni: oraliq, yakuniy, mock (1-qadam: faqat test savollari)
**Holat:** 2-qadam qurildi (sinovdan o'tdi, commit qilinmagan) · **Sana:** 2026-12-13 · Blok: [13](13-qabul-bloki-imtihon.md)

## Maqsad
Muallif paneli tuzgan imtihon varag'ini (oraliq, yakuniy, mock) **butun guruhga** tayinlash va markazdagi planshetlarda imtihonchi nazoratida o'tkazish. Natija avtomatik hisoblanadi. Qabul (daraja aniqlash) testiga tegilmaydi: u o'z holicha ishlaydi.

## Qarorlar (foydalanuvchi)
- Rasmiy imtihon **veb runnerda, markaz planshetida, imtihonchi nazoratida**. Mobil ilova qurilmaydi.
- Tayinlash **butun guruhga**. Planshet 5 ta, guruh 15 tagacha, shuning uchun imtihonchi to'lqin bilan (A yo'li): har a'zoga alohida topshirish yozuvi yaratiladi, imtihonchi bo'sh planshetga navbatdagini qo'yadi. PIN bilan bir vaqtda o'tkazish keyin.
- **1-qadamda faqat test savollari:** `mcq` (variantli) va `short` (qisqa javob). Writing/speaking, AI baholash va listening keyingi qadam.
- Aralashmaslik: har imtihon o'z yozuviga bog'langan, planshetda bitta faol imtihon, tugagach planshet bo'shaydi.

## Anti-maqsadlar
Qabul testi o'zgarmasin. `student_intakes.test_results` ga oraliq/yakuniy natija yozilmaydi (u daraja aniqlash uchun, guruhlash shunga tayanadi).

## Mavjud holat (qayta ishlatiladi)
- Varaqlar: `exam_papers` (kind mock/midterm/final/other, fan, davomiylik, holat draft/published), `exam_sections` (skill: general/listening/reading/writing/speaking, matn `passage`, `audio_url`), `exam_section_questions` (mcq/short/open, `options`, `correct_index`, `answer`, `points`).
- Guruh a'zolari: `group_members(group_id, student_id)`, `student_id` = `student_intakes.id`.
- Planshet: `exam_tablets` (5 ta qator; `assign` tasodifiy bo'sh, yoniq planshetni qulflab biriktiradi; bosqichlar test → psych → done; `release`). Rejim CHECK hozir `placement|cefr`.
- Planshet runner: `TabletPage` (`ExamTestRunner`, `PsychTest`, `SkillTestRunner`). Rol `tablet` ochilgan testni oladi.

## Ma'lumotlar modeli (yangi migratsiya `1801300000000-ExamEvents`)
**`exam_events`** (imtihon voqeasi = bitta guruhga bitta varaq)
- `id`, `paper_id` (FK, SET NULL), `group_id` (FK, CASCADE), `title`, `kind`, `subject`
- `exam_date` date, `time_limit_min` (varaqdan standart, imtihonchi o'zgartiradi, null = cheksiz)
- `paper_snapshot` jsonb: **tayinlash paytida qotirilgan varaq** (bo'limlar, matnlar, savollar, to'g'ri javoblar, ballar). Muallif keyin o'zgartirsa ham hamma o'quvchi bir xil savol oladi.
- `status` open | closed, `created_by`, `created_at`
- UNIQUE (`paper_id`, `group_id`, `exam_date`).

**`exam_sittings`** (har o'quvchi uchun bitta topshirish yozuvi)
- `id`, `event_id` (FK, CASCADE), `student_id` (FK `student_intakes`), UNIQUE (`event_id`, `student_id`)
- `status`: waiting → in_progress → submitted; yoki absent, cancelled
- `question_order` jsonb (shu o'quvchining savol tartibi), `answers` jsonb
- `score`, `max_score`, `section_scores` jsonb, `ended` (completed | time)
- `started_at`, `deadline_at`, `submitted_at`, `tablet_id`

**`exam_tablets`**: `mode` CHECK ga `paper` qo'shiladi, yangi `sitting_id` ustuni (FK, SET NULL). `student_id` va `student_name` to'ldiriladi (mavjud panellar ko'rsin), `subject` = voqea nomi.

## Qoidalar
- **Tayinlash:** varaq `published` bo'lishi shart. Guruh fani va varaq fani mos kelmasa rad etiladi (imtihonchi tasdiqlab o'tkazishi mumkin: `force`). Faqat `group_members` dagi o'quvchilar uchun yozuv ochiladi. Bo'sh guruh uchun rad.
- **1-qadam cheklovi:** varaqda `open` savol yoki `listening`, `writing`, `speaking` bo'lim bo'lsa tayinlab bo'lmaydi: "Bu varaqda hali qo'llab-quvvatlanmaydigan bo'lim bor". Matni (`passage`) bor `general` va `reading` bo'limlar qo'llab-quvvatlanadi, matn savollar tepasida ko'rsatiladi.
- **Boshlash (planshetga qo'yish):** faqat imtihonchi (va superadmin). Bitta tranzaksiyada: yozuv `waiting` bo'lsa, bo'sh planshetni qulflash (mavjud `assign` mantiqi), `in_progress`, `started_at`, `deadline_at = now + time_limit`, savol tartibi aralashtiriladi (yonma-yon planshetlarda ko'chirishga qarshi, mening qarorim). O'quvchi allaqachon boshqa planshetda bo'lsa 409.
- **Topshirish:** planshet javoblarni yuboradi. Server `deadline_at` dan keyin kelgan javobni ham qabul qiladi, `ended = time` deb belgilaydi va kelgan javoblarni hisoblaydi (javob vaqti alohida saqlanmaydi). Muddat tugaganda planshet o'zi topshiradi. Takror topshirish 409.
- **Ball:** `mcq` — indeks mos kelsa `points`; `short` — bo'sh joy va katta-kichik harflar farqisiz, bitta aniq javob mos kelsa `points`; bo'sh javob 0. Bo'lim bo'yicha va jami ball saqlanadi.
- **Bekor qilish:** `in_progress` ni imtihonchi bekor qiladi, yozuv `waiting` ga qaytadi, javoblar saqlanmaydi, planshet bo'shaydi (placement bilan bir xil). "Kelmadi" yozuvni `absent` qiladi.
- **Yopish:** voqea `closed` bo'lganda `waiting` yozuvlar `absent` ga o'tadi.

## API (rollar: superadmin, examiner; planshet o'qishi: tablet)
- `POST /exam-events` — {paperId, groupId, examDate, timeLimitMin?, force?}
- `GET /exam-events?date=` — ro'yxat va hisoblagichlar; `GET /exam-events/:id` — voqea, o'quvchilar holati va ballari
- `POST /exam-events/:id/close`
- `POST /exam-sittings/:id/start` — planshetga qo'yish; `POST /exam-sittings/:id/cancel`; `POST /exam-sittings/:id/absent`
- `GET /exam-sittings/:id/paper` — o'quvchi uchun varaq (to'g'ri javobsiz), qolgan soniyalar (rollar: tablet, examiner, superadmin)
- `POST /exam-sittings/:id/submit` — {answers}

## Ekranlar
**Imtihonchi paneli** (`/admin/exam/...`):
- **Imtihon tayinlash** (yangi bo'lim): guruh, varaq, sana, vaqt tanlanadi; varaq mosligi haqida ogohlantirish; voqealar ro'yxati.
- **Voqea sahifasi:** guruh a'zolari va holat belgilari (kutmoqda / testda / topshirdi / kelmadi), "Planshetga qo'yish" va "Keyingisini qo'yish", "Kelmadi", "Bekor qilish", voqeani yopish. Tepada progress: "15 kishidan 5 tasi testda, 4 tasi topshirdi, 6 tasi kutmoqda".
- **Bugungi imtihonlar:** qabul navbati yonida bugungi guruh imtihonlari kartalari.
- **Planshetlar:** band planshetda "Oraliq · 7-A · Ali V." kabi yozuv.
- **Natijalar:** qabul natijalari yonida "Guruh imtihonlari" ro'yxati (ball, foiz, topshirmaganlar).

**Planshet** (`PaperTestRunner`, rejim `paper`): voqea nomi va o'quvchi ismi katta; bo'limlar (matn ustida, savollar ostida); `mcq` — variantlar, `short` — matn maydoni; taymer; "Topshirish" tasdiqlash bilan; saqlashda xato bo'lsa javoblar yo'qolmaydi, qayta urinish; keyin "Rahmat" ekrani va planshet 8 soniyada bo'shaydi. So'rovnoma (psych) o'tkazib yuboriladi.

## Chegaralar va xavflar
- 15 o'quvchi, 5 planshet: ~3 to'lqin, bu A yo'lining narxi.
- Varaq faqat `published` bo'lganda tayinlanadi; hozir hammasi qoralama, ya'ni sinash uchun muallif bitta varaq nashr qilishi kerak.
- Bitta aniq javobli `short`: muallif bir nechta to'g'ri variant kiritolmaydi (keyin kengaytiriladi).
- Natija hali o'qituvchi paneliga va hisobotga uzatilmaydi (4-qadam).

## Reja
1. **Imtihonchi paneli (bajarildi)**
2. **Tayinlash va topshirish (shu hujjat):** migratsiya, server (voqea, yozuv, ball), imtihonchi sahifalari, `PaperTestRunner`, testlar
3. AI bilan writing baholash (DeepSeek, shaxsiy ma'lumotsiz, imtihonchi tuzatadi)
4. Natijalar tarixi, o'qituvchi paneliga va hisobotga uzatish
5. Listening (audio), speaking (ovoz→matn), PIN rejimi, mashq rejimi

## Ochiq (kichik, mening qarorlarim, o'zgartirish mumkin)
- Savol tartibini aralashtirish yoqilgan.
- Guruh fani bilan varaq fani mos kelmasa rad (imtihonchi tasdiqlashi mumkin).
- Planshet soni 5 da qoladi (mavjud cheklov).

## Qurildi (2026-12-13)
- Server: `server/src/exam-events/` (`exam-event-logic.ts` toza mantiq + 12 test, servis, controller), migratsiya `1801300000000-ExamEvents`. Qo'shimcha endpointlar imtihonchi uchun: `GET /exam-events/papers` (nashr qilingan varaqlar, mumkin bo'lmaganlarning sababi) va `GET /exam-events/groups`.
- Klient: `services/examEventsApi.ts`, `admin/ExamEventsPage.tsx` (Imtihon tayinlash), `admin/ExamEventPage.tsx` (voqea), `qabul/PaperTestRunner.tsx` (planshet), bugungi imtihonlar kartasi, natijalar jadvali, `useExamDesk.cancel` guruh imtihonini bekor qila oladi.
- Sinov: jonli bazada servis (tayinlash qoidalari, planshetga qo'yish, 409 holatlari, ball, bekor qilish, kech topshirish, yopish) va brauzerda mock bilan (sahifalar, planshet, javoblarning yangilanishdan keyin saqlanishi). Haqiqiy imtihonchi hisobi bilan HTTP orqali sinalmagan.
- Qolgan: `docs/TEST-REJA.md` ga yangi stsenariylar; muallif kamida bitta mcq/short varaqni nashr qilishi kerak.

## Fan shablonlari (2026-12-14)
- Muallif paneli: varaq yaratishda **shablon** va **fan** ro'yxatdan tanlanadi (`client/src/author/paperTemplates.ts`). Bo'sh varaqda ham shablonni qo'llash mumkin.
- Shablonlar: Maktab fani testi, Ona tili / Rus tili, Milliy sertifikat, CEFR / IELTS (4 skill), SAT English, SAT Math. Bo'limlar va vaqtlar tayyor, savollarni muallif qo'shadi. Nashr qilishdan oldin har bo'limda savol bo'lishi kerak (yoki bo'limni o'chirish).
- Fan ro'yxati server `exam-papers/exam-subjects.ts` bilan bir xil. Server fan nomini harf registri va bo'shliqdan qat'i nazar ro'yxatdagiga keltiradi, spec kurslardagi fanlar ro'yxatda borligini tekshiradi. Migratsiya `1801600000000`.
- Ona tili va Milliy sertifikat shablonlaridagi yozma/ochiq bo'limli varaqlar hozircha guruhga tayinlanmaydi (writing va ochiq savollar AI bosqichida qo'llab-quvvatlanadi). Faqat test qismi bilan nashr qilsa bo'ladi.
- Ingliz tili oddiy kursi 3 bosqichli placement testi varaq emas, savol bankida (`PlacementBankPage`).

## Muallif paneli: tur sahifalari (2026-12-14)
- Chap menyuda yig'iladigan guruh **IMTIHON VARAQLARI**: Barcha varaqlar, Maktab fanlari, Ona tili va Rus tili, Ingliz tili (CEFR, IELTS), SAT, Milliy sertifikat (`author/paperPages.ts`, marshrut `/exams/:slug`). Faol sahifa ichida guruh o'zi ochiq turadi, holat saqlanadi.
- Varaq `format` ustuni (migratsiya `1801700000000`): shablon id si, sahifa shu bo'yicha ajratadi. Eski varaqlar fan va bo'limlariga qarab taxminan to'ldirildi, aniqlanmaganlari faqat «Barcha varaqlar» da.
- Tur sahifasida yaratish va PDF yuklash shu turning shabloniga qulflangan, fan ro'yxati shablonga mos (SAT English = Ingliz tili, SAT Math = Matematika). JSON import faqat «Barcha varaqlar» da.
- Keyingi qadamlar (kelishilgan tartib): 2) savolga rasm va formula, 3) fayldan yuklashni yaxshilash, 4) SAT Math kalkulyator/grafik (Desmos), 5) Ona tili yozma ishi va AI baholash.

## Savolga rasm va formula (2026-12-14)
- **Formula:** `$x^2$` (qator ichida), `$$\frac{a}{b}$$` (alohida qatorda), `\$` (oddiy dollar). KaTeX bilan ko'rsatiladi (`client/src/components/RichText.tsx`, ajratish `client/src/lib/mathText.ts`). "5$ yoki 6$" kabi narx matn bo'lib qoladi. Muallif tahrirlagichida tez tugmalar (x², kasr, ildiz, indeks, ≤, π) va jonli ko'rinish bor.
- **Rasm:** har savolga bitta rasm (chizma, grafik, jadval), `exam_section_questions.image_url` (migratsiya `1801800000000`), mavjud `/uploads/image` orqali yuklanadi. Server faqat `/uploads/<nom>.jpg|png|webp` ni qabul qiladi.
- **Planshet:** guruh imtihoni runneri formula va rasmni ko'rsatadi, rasm qotirilgan varaqqa (snapshot) o'tadi.
- **Qilinmagan:** variantlarga rasm, qabul testi savol banki (`exam_questions`) uchun formula/rasm, PDF importda formula va rasmni tanish.

## Fan bo'yicha sahifalar (2026-12-14)
Muallif panelida har fan o'z sahifasiga ega (Matematika, Fizika, Kimyo, Biologiya, Tarix, Huquq, Ona tili, Rus tili, Ingliz tili, IELTS). Sahifada faqat shu fan varaqlari va faqat shu fanda o'tkaziladigan formatlar bor (`client/src/author/paperPages.ts`): oddiy kurs testi, milliy sertifikat, SAT Math (Matematika), SAT English va CEFR (Ingliz tili). Fan sahifadan olinadi, varaq ichida tanlanmaydi. Server ham format fanga mosligini tekshiradi (`FORMAT_SUBJECTS`). Turk tili uchun imtihon formati hozircha yo'q.

## Ixcham tahrirlagich va PDF + audio (2026-12-14)
- **Ko'p savolli varaq:** savollar 44px yig'ma qator (raqam, qisqa matn, belgilar: rasm, formula, tekshirilmagan, to'liq emas). Bosilganda ochiladi. Bo'lim tepasida yopishqoq savol raqamlari paneli (sariq: AI tekshirmagan, qizil: to'liq emas), "Hammasini ochish/yig'ish".
- **Nashr qilishdan oldin paneli:** audiosiz listening, bo'sh bo'lim, to'liq bo'lmagan savollar, AI tekshirmagan savollar. Har qatorda "Birinchisiga o'tish", AI savollar uchun "Hammasini tasdiqlash".
- **PDF import + audio:** PDF oynasida (Listening bo'limi bor shablonda) bir yoki bir nechta audio fayl tanlanadi. Server `audio-assign.ts`: 1 ta audio hamma listening bo'limga, N ta audio tartib bilan. Tahrirlagichda audio "Barcha Listening bo'limlariga" tugmasi bilan qo'llanadi.
- **Qilinmadi:** variantlarga rasm, PDF'da formula va rasmni tanish.
