import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul formasidagi kurslarga mos qolgan test fanlari: Huquq, Rus tili va
 * adabiyoti, Turk tili, IELTS. Har fan 3 bosqich × 15 savol, 4 variantli.
 * To'g'ri javob o'rni savol tartibiga qarab aylantiriladi (test baribir aralashtiradi).
 * Eski variantsiz savollar o'chirilmaydi, faqat faolsizlantiriladi.
 */
type Q = [prompt: string, correct: string, w1: string, w2: string, w3: string];
const q = (prompt: string, correct: string, w1: string, w2: string, w3: string): Q => [prompt, correct, w1, w2, w3];

const BANKS: Record<string, [Q[], Q[], Q[]]> = {
  Huquq: [
    [
      q('Davlatning asosiy qonuni qaysi?', 'Konstitutsiya', 'Jinoyat kodeksi', 'Mehnat kodeksi', 'Fuqarolik kodeksi'),
      q('O‘zbekiston Konstitutsiyasi qachon qabul qilingan?', '1992-yil 8-dekabr', '1991-yil 1-sentabr', '1995-yil 8-dekabr', '2000-yil 1-yanvar'),
      q('O‘zbekistonda saylov huquqi necha yoshdan beriladi?', '18 yoshdan', '16 yoshdan', '21 yoshdan', '25 yoshdan'),
      q('Huquq nima?', 'Davlat o‘rnatgan va himoya qiladigan umumiy majburiy qoidalar', 'Faqat axloq qoidalari', 'Faqat urf-odatlar', 'Faqat diniy qoidalar'),
      q('Shaxsni tasdiqlovchi asosiy hujjat qaysi?', 'Pasport (ID-karta)', 'Maktab tabeli', 'Sayohat chiptasi', 'To‘lov kvitansiyasi'),
      q('Davlat ramzlari qaysilar?', 'Bayroq, gerb, madhiya', 'Bayroq, pul, qo‘shiq', 'Gerb, kitob, bayroq', 'Madhiya, xarita, gerb'),
      q('Qonunlarni kim qabul qiladi?', 'Oliy Majlis', 'Faqat sud', 'Hokim', 'Maktab direktori'),
      q('Inson huquqlari umumjahon deklaratsiyasini qaysi tashkilot qabul qilgan?', 'BMT', 'NATO', 'YUNESKO', 'BRICS'),
      q('Quyidagilardan qaysi biri bolaning huquqi?', 'Ta’lim olish huquqi', 'Soliq to‘lash', 'Harbiy xizmat', 'Saylanish'),
      q('Umumiy qoidaga ko‘ra, jinoiy javobgarlik necha yoshdan boshlanadi?', '16 yoshdan', '14 yoshdan', '18 yoshdan', '21 yoshdan'),
      q('Huquqbuzarlik nima?', 'Qonunga xilof, aybli harakat', 'Qonuniy harakat', 'Tabiiy hodisa', 'Axloqiy me’yor'),
      q('O‘zbekistonning davlat tili qaysi?', 'O‘zbek tili', 'Rus tili', 'Ingliz tili', 'Tojik tili'),
      q('Qonunni buzgan shaxs nimaga duch keladi?', 'Javobgarlikka', 'Mukofotga', 'Imtiyozga', 'Ish haqiga'),
      q('Qonun nima?', 'Oliy yuridik kuchga ega normativ akt', 'Shaxsiy xat', 'Shartnoma', 'Sud hukmi'),
      q('Konstitutsiya kuni qachon nishonlanadi?', '8 dekabr', '1 sentabr', '21 mart', '9 may'),
    ],
    [
      q('Hokimiyat bo‘linishi qaysi tarmoqlarga ajraladi?', 'Qonun chiqaruvchi, ijro etuvchi, sud', 'Harbiy, siyosiy, diniy', 'Mahalliy va markaziy', 'Prezident, hokim, sudya'),
      q('Sud hokimiyatining asosiy vazifasi nima?', 'Odil sudlovni amalga oshirish', 'Qonun qabul qilish', 'Soliq yig‘ish', 'Saylov o‘tkazish'),
      q('O‘zbekistonda nikoh yoshi necha?', '18 yosh', '16 yosh', '21 yosh', '20 yosh'),
      q('Mehnat shartnomasi kimlar o‘rtasida tuziladi?', 'Ish beruvchi va xodim', 'Ota-ona va bola', 'Sudya va advokat', 'Davlat va fuqaro'),
      q('Fuqarolik nima?', 'Shaxsning davlat bilan barqaror huquqiy aloqasi', 'Yashash joyi', 'Millati', 'Kasbi'),
      q('Prokuraturaning asosiy vazifasi nima?', 'Qonunlar ijrosi ustidan nazorat', 'Qonun qabul qilish', 'Soliq yig‘ish', 'Ta’lim berish'),
      q('Advokat kim?', 'Shaxsga malakali huquqiy yordam ko‘rsatuvchi', 'Sudya', 'Prokuror', 'Soliq inspektori'),
      q('Jinoyat kodeksi nimani belgilaydi?', 'Jinoyatlar va ularga jazolarni', 'Nikoh tartibini', 'Soliq stavkasini', 'Ish haqini'),
      q('Fuqarolik munosabatlarini tartibga soluvchi asosiy hujjat qaysi?', 'Fuqarolik kodeksi', 'Jinoyat kodeksi', 'Soliq kodeksi', 'Jinoyat-protsessual kodeks'),
      q('Mulk huquqi nimani anglatadi?', 'Narsaga egalik qilish, foydalanish va tasarruf etish huquqi', 'Faqat ijaraga olish', 'Faqat meros olish', 'Soliq to‘lash'),
      q('Referendum nima?', 'Umumxalq ovoz berishi', 'Sud majlisi', 'Maktab yig‘ini', 'Matbuot anjumani'),
      q('Voyaga yetmaganlar huquqlarini himoya qilishda ishtirok etadi:', 'Vasiylik va homiylik organlari', 'Soliq inspeksiyasi', 'Bojxona', 'Birja'),
      q('Qonun kuchga kirishi uchun nima kerak?', 'Rasmiy e’lon qilinishi', 'Faqat muhokama qilinishi', 'Reklama qilinishi', 'Hokim roziligi'),
      q('Ta’lim olish huquqi qaysi hujjatda kafolatlangan?', 'Konstitutsiyada', 'Bayroq haqidagi qonunda', 'Faqat maktab ustavida', 'Haydovchilik guvohnomasida'),
      q('Qonunlarning Konstitutsiyaga muvofiqligini qaysi organ tekshiradi?', 'Konstitutsiyaviy sud', 'Soliq qo‘mitasi', 'Markaziy bank', 'Bojxona qo‘mitasi'),
    ],
    [
      q('Huquq normasining tarkibiy qismlari qaysilar?', 'Gipoteza, dispozitsiya, sanksiya', 'Sabab va oqibat', 'Ega va kesim', 'Maqsad va vosita'),
      q('Legitimlik nima?', 'Hokimiyatning xalq tomonidan tan olinishi', 'Qonunga ziddlik', 'Faqat kuchga tayanish', 'Jazo turi'),
      q('Huquqiy davlatning asosiy belgisi qaysi?', 'Qonun ustuvorligi', 'Hokimiyatning bir kishida jamlanishi', 'Sudning yo‘qligi', 'Matbuotning cheklanishi'),
      q('Delikt nima?', 'Huquqbuzarlik', 'Shartnoma', 'Nikoh', 'Meros'),
      q('Muomala layoqati to‘liq qachon yuzaga keladi?', '18 yoshdan', '14 yoshdan', '16 yoshdan', 'Tug‘ilgandan'),
      q('Aybsizlik prezumpsiyasi nimani bildiradi?', 'Ayb isbotlanmaguncha shaxs aybsiz hisoblanadi', 'Har kim ayblidir', 'Sud faqat gumon qiladi', 'Guvoh ayblanadi'),
      q('Huquq subyekti kim?', 'Huquq va burchlarning tashuvchisi', 'Huquq obyekti', 'Jazo turi', 'Sud qarori'),
      q('Amnistiya nima?', 'Shaxslar doirasini jazodan ozod qiluvchi akt', 'Jazoni og‘irlashtirish', 'Sud tarkibini o‘zgartirish', 'Saylov o‘tkazish'),
      q('Kodeks nima?', 'Tizimlashtirilgan yirik qonun', 'Sud hukmi', 'Buyruq', 'Shaxsiy xat'),
      q('Xalqaro huquqning asosiy subyekti kim?', 'Davlat', 'Bola', 'Korxona', 'Maktab'),
      q('Konstitutsiya boshqa qonunlarga nisbatan qanday kuchga ega?', 'Eng yuqori yuridik kuchga', 'Past kuchga', 'Teng kuchga', 'Kuchsiz'),
      q('Fuqarolik-huquqiy javobgarlik asosan nimaga qaratilgan?', 'Zararni qoplashga', 'Qamoqqa olishga', 'Ishdan bo‘shatishga', 'Mulkni musodara etishga'),
      q('Zaruriy mudofaa nima?', 'Huquqqa tajovuzdan himoyalanish huquqi', 'Intiqom olish', 'Jazo berish', 'Qasos'),
      q('Normativ-huquqiy akt nima?', 'Umumiy majburiy qoidalarni o‘z ichiga olgan rasmiy hujjat', 'Shaxsiy xat', 'Shartnoma', 'Sud hukmi'),
      q('Quyidagi huquqiy javobgarlik turlaridan qaysi biri eng og‘ir oqibatlarga olib keladi?', 'Jinoiy javobgarlik', 'Intizomiy javobgarlik', 'Axloqiy javobgarlik', 'Moddiy javobgarlik'),
    ],
  ],
  'Rus tili va adabiyoti': [
    [
      q('Какая часть речи отвечает на вопрос «что делать?»', 'Глагол', 'Существительное', 'Прилагательное', 'Наречие'),
      q('Сколько букв в русском алфавите?', '33', '32', '30', '36'),
      q('Выберите существительное.', 'Книга', 'Читать', 'Красивый', 'Быстро'),
      q('Найдите антоним к слову «большой».', 'Маленький', 'Огромный', 'Высокий', 'Широкий'),
      q('Как правильно: множественное число слова «стол»?', 'Столы', 'Стола', 'Столь', 'Столей'),
      q('Какое слово написано правильно?', 'Корова', 'Карова', 'Курова', 'Корава'),
      q('Какой знак ставится в конце вопросительного предложения?', 'Вопросительный знак', 'Точка', 'Восклицательный знак', 'Запятая'),
      q('Какого рода слово «окно»?', 'Среднего', 'Мужского', 'Женского', 'Общего'),
      q('Найдите синоним к слову «весёлый».', 'Радостный', 'Грустный', 'Печальный', 'Хмурый'),
      q('Сколько гласных букв в русском алфавите?', '10', '6', '8', '12'),
      q('Выберите прилагательное.', 'Красный', 'Бежать', 'Дом', 'Вдруг'),
      q('Кто автор «Сказки о царе Салтане»?', 'А. С. Пушкин', 'М. Ю. Лермонтов', 'Л. Н. Толстой', 'Н. В. Гоголь'),
      q('Как называется изменяемая часть слова в конце?', 'Окончание', 'Приставка', 'Суффикс', 'Основа'),
      q('Какой частью речи является слово «солнце»?', 'Существительное', 'Глагол', 'Наречие', 'Союз'),
      q('В каком слове есть мягкий знак?', 'Конь', 'Стол', 'Дом', 'Мак'),
    ],
    [
      q('В каком падеже слово «книгу» в предложении «Я читаю книгу»?', 'Винительный', 'Именительный', 'Родительный', 'Дательный'),
      q('Какой частью речи является слово «быстро»?', 'Наречие', 'Прилагательное', 'Существительное', 'Глагол'),
      q('Какой буквой пишется слог после «ш» в слове «ши»?', 'И', 'Ы', 'Я', 'Ю'),
      q('Сколько склонений у существительных в русском языке?', 'Три', 'Два', 'Четыре', 'Пять'),
      q('Определите время глагола «читал».', 'Прошедшее', 'Настоящее', 'Будущее', 'Неопределённое'),
      q('Что такое корень слова?', 'Главная значимая часть слова', 'Окончание', 'Приставка', 'Знак препинания'),
      q('Найдите подлежащее: «Мама мыла раму».', 'Мама', 'Мыла', 'Раму', 'Подлежащего нет'),
      q('Кто автор романа в стихах «Евгений Онегин»?', 'А. С. Пушкин', 'М. Ю. Лермонтов', 'Ф. М. Достоевский', 'И. С. Тургенев'),
      q('Найдите однокоренное слово к слову «вода».', 'Водяной', 'Ходить', 'Воздух', 'Вор'),
      q('Сколько падежей в русском языке?', 'Шесть', 'Пять', 'Семь', 'Четыре'),
      q('Какой знак ставится перед союзом «а» в сложном предложении?', 'Запятая', 'Точка', 'Двоеточие', 'Тире'),
      q('Найдите синоним к слову «храбрый».', 'Смелый', 'Трусливый', 'Ленивый', 'Слабый'),
      q('Кто автор рассказа «Муму»?', 'И. С. Тургенев', 'Л. Н. Толстой', 'А. П. Чехов', 'М. Горький'),
      q('Какой частью речи является слово «красота»?', 'Существительное', 'Прилагательное', 'Глагол', 'Наречие'),
      q('Найдите антоним к слову «добро».', 'Зло', 'Радость', 'Дружба', 'Свет'),
    ],
    [
      q('Кто автор романа «Война и мир»?', 'Л. Н. Толстой', 'Ф. М. Достоевский', 'И. С. Тургенев', 'А. С. Пушкин'),
      q('Кто автор романа «Преступление и наказание»?', 'Ф. М. Достоевский', 'Л. Н. Толстой', 'Н. В. Гоголь', 'А. П. Чехов'),
      q('Кто автор поэмы «Мёртвые души»?', 'Н. В. Гоголь', 'А. С. Пушкин', 'М. Ю. Лермонтов', 'Н. А. Некрасов'),
      q('Кто автор романа «Герой нашего времени»?', 'М. Ю. Лермонтов', 'А. С. Пушкин', 'И. А. Гончаров', 'Л. Н. Толстой'),
      q('Что такое метафора?', 'Скрытое сравнение, перенос значения', 'Преувеличение', 'Повторение звуков', 'Противопоставление'),
      q('Что такое эпитет?', 'Образное определение', 'Вид рифмы', 'Часть сюжета', 'Диалог героев'),
      q('Что такое гипербола?', 'Художественное преувеличение', 'Сравнение', 'Олицетворение', 'Умолчание'),
      q('Что содержит сложноподчинённое предложение?', 'Главную и придаточную части', 'Две равноправные части', 'Только одну основу', 'Только однородные члены'),
      q('Каким размером написана строка «Мой дядя самых честных правил»?', 'Ямб', 'Хорей', 'Дактиль', 'Амфибрахий'),
      q('Какое произведение А. С. Пушкина написано в стихах?', '«Евгений Онегин»', '«Капитанская дочка»', '«Дубровский»', '«Пиковая дама»'),
      q('На какой вопрос отвечает деепричастие?', 'Что делая? Что сделав?', 'Какой?', 'Что делать?', 'Где?'),
      q('Кто автор пьесы «Вишнёвый сад»?', 'А. П. Чехов', 'М. Горький', 'И. А. Бунин', 'А. Н. Островский'),
      q('Что такое причастие?', 'Особая форма глагола с признаками прилагательного', 'Часть слова', 'Вид союза', 'Падеж'),
      q('Кто автор романа «Мастер и Маргарита»?', 'М. А. Булгаков', 'Б. Л. Пастернак', 'М. А. Шолохов', 'В. В. Набоков'),
      q('Сколько самостоятельных частей речи в русском языке?', 'Десять', 'Семь', 'Двенадцать', 'Пять'),
    ],
  ],
  'Turk tili': [
    [
      q('“Merhaba” so‘zining ma’nosi nima?', 'Salom', 'Xayr', 'Rahmat', 'Kechirasiz'),
      q('“Teşekkür ederim” nima degani?', 'Rahmat', 'Salom', 'Iltimos', 'Xayr'),
      q('Türkiye’nin başkenti neresidir?', 'Ankara', 'İstanbul', 'İzmir', 'Bursa'),
      q('“Öğrenci” so‘zi nima degani?', 'O‘quvchi', 'O‘qituvchi', 'Kitob', 'Maktab'),
      q('“Kitap” so‘zi nima degani?', 'Kitob', 'Daftar', 'Qalam', 'Stol'),
      q('“Su” so‘zi nima degani?', 'Suv', 'Sut', 'Choy', 'Non'),
      q('“Evet” so‘zi nima degani?', 'Ha', 'Yo‘q', 'Balki', 'Hozir'),
      q('“Hayır” so‘zi nima degani?', 'Yo‘q', 'Ha', 'Yaxshi', 'Ko‘p'),
      q('Türk alfabesinde kaç harf var?', '29', '26', '32', '28'),
      q('“Günaydın” ne zaman söylenir?', 'Ertalab', 'Kechqurun', 'Tunda', 'Tushlikda'),
      q('“Anne” so‘zi nima degani?', 'Ona', 'Ota', 'Opa', 'Aka'),
      q('“Okul” so‘zi nima degani?', 'Maktab', 'Uy', 'Bozor', 'Bog‘'),
      q('“Üç” soni nechaga teng?', '3', '2', '5', '4'),
      q('“Güzel” so‘zi nima degani?', 'Chiroyli', 'Yomon', 'Katta', 'Eski'),
      q('“Adın ne?” nima degani?', 'Isming nima?', 'Yoshing nechada?', 'Qayerdansan?', 'Nima qilyapsan?'),
    ],
    [
      q('“Ben okula gidiyorum.” cümlesi hangi zamandadır?', 'Şimdiki zaman', 'Geçmiş zaman', 'Gelecek zaman', 'Geniş zaman'),
      q('“Evde” kelimesindeki -de eki hangi halin ekidir?', 'Bulunma (-da/-de) hali', 'Yönelme hali', 'Çıkma hali', 'Belirtme hali'),
      q('Hangisi çoğul ekidir?', '-lar / -ler', '-dan / -den', '-mak / -mek', '-lik / -lık'),
      q('“Dün sinemaya gittim.” cümlesi hangi zamandadır?', 'Geçmiş zaman', 'Şimdiki zaman', 'Gelecek zaman', 'Emir kipi'),
      q('“Yarın ______ gideceğim.” cümlesindeki boşluğa hangisi gelir?', 'İstanbul’a', 'İstanbul’da', 'İstanbul’dan', 'İstanbul’u'),
      q('“Uzun” kelimesinin zıt anlamlısı hangisidir?', 'Kısa', 'Geniş', 'Büyük', 'Yüksek'),
      q('Hangisi bir meslek adıdır?', 'Doktor', 'Masa', 'Kalem', 'Güzel'),
      q('“Ben, sen, o” sözcükleri hangi türdendir?', 'Zamir', 'İsim', 'Fiil', 'Sıfat'),
      q('“Çalışmak” fiilinin emir kipi (sen) hangisidir?', 'Çalış', 'Çalışır', 'Çalıştı', 'Çalışacak'),
      q('“Elma” kelimesinin çoğul hali hangisidir?', 'Elmalar', 'Elmaler', 'Elmaları', 'Elmalık'),
      q('“Annem yemek yapıyor.” cümlesinin öznesi hangisidir?', 'Annem', 'Yemek', 'Yapıyor', 'Özne yok'),
      q('“Saat kaç?” sorusu neyi sorar?', 'Vaqtni', 'Narxni', 'Yoshni', 'Joyni'),
      q('“Kırmızı” kelimesi neyi bildirir?', 'Rang', 'Hayvon', 'Meva', 'Shahar'),
      q('“Gelmek” fiilinin geçmiş zaman (ben) çekimi hangisidir?', 'Geldim', 'Geliyorum', 'Geleceğim', 'Gelirim'),
      q('“Çok” kelimesi ne demek?', 'Ko‘p', 'Oz', 'Hech', 'Kam'),
    ],
    [
      q('“Eğer yağmur yağarsa, evde ______.” boşluğa hangisi gelir?', 'kalırım', 'kalmak', 'kalan', 'kalarak'),
      q('“Dün gelen misafir benim arkadaşımdı.” cümlesinde “gelen” nedir?', 'Sıfat-fiil (ortaç)', 'Zarf-fiil', 'Mastar', 'Edat'),
      q('Türkiye Cumhuriyeti hangi yıl ilan edilmiştir?', '1923', '1919', '1938', '1453'),
      q('İstanbul’u fetheden padişah kimdir?', 'Fatih Sultan Mehmet', 'Yavuz Sultan Selim', 'Kanuni Sultan Süleyman', 'Osman Gazi'),
      q('“Elini taşın altına koymak” deyimi ne demektir?', 'Mas’uliyatni o‘z zimmasiga olmoq', 'Toshni ko‘tarmoq', 'Qo‘lini yuvmoq', 'Ishdan bo‘shamoq'),
      q('Hangisi büyük ünlü uyumuna uygun çoğul biçimdir?', 'Kitaplar', 'Kitapler', 'Evlar', 'Gözlar'),
      q('“Ders çalışmadığı için sınavı ______.” boşluğa hangisi gelir?', 'geçemedi', 'geçti', 'geçecek', 'geçer'),
      q('“Hem … hem de …” bağlacı neyi bildirir?', 'Birlikte bulunmayı', 'Zıtlığı', 'Sebebi', 'Koşulu'),
      q('“Çocuklar bahçede oynuyor.” cümlesinde “bahçede” hangi görevdedir?', 'Yer tamlayıcısı (zarf tümleci)', 'Nesne', 'Özne', 'Yüklem'),
      q('“Gitmeliyim” hangi kip ile çekimlenmiştir?', 'Gereklilik kipi', 'İstek kipi', 'Emir kipi', 'Şart kipi'),
      q('Türkiye’nin en kalabalık şehri hangisidir?', 'İstanbul', 'Ankara', 'İzmir', 'Antalya'),
      q('“Okuyarak” kelimesindeki -arak eki nedir?', 'Zarf-fiil eki', 'Çoğul eki', 'İyelik eki', 'Hal eki'),
      q('Hangisi doğru yazılmıştır?', 'Yalnız', 'Yanlız', 'Yalnızz', 'Yalnis'),
      q('“Bu kitabı okudun mu?” cümlesi hangi türdendir?', 'Soru cümlesi', 'Emir cümlesi', 'Dilek cümlesi', 'Ünlem cümlesi'),
      q('“Yazarak” kelimesinde “yaz-” nedir?', 'Fiil kökü', 'İsim kökü', 'Çoğul eki', 'Hal eki'),
    ],
  ],
  IELTS: [
    [
      q('I haven’t seen him ___ last week.', 'since', 'for', 'ago', 'during'),
      q('The weather was ___ cold that we stayed inside.', 'so', 'such', 'too', 'very'),
      q('Choose the word closest in meaning to “improve”.', 'enhance', 'reduce', 'ignore', 'postpone'),
      q('She is interested ___ learning languages.', 'in', 'on', 'at', 'for'),
      q('If I ___ rich, I would travel the world.', 'were', 'am', 'will be', 'would be'),
      q('“The graph shows an upward trend” means that the figures are:', 'increasing', 'decreasing', 'stable', 'missing'),
      q('Which word is a synonym for “huge”?', 'enormous', 'tiny', 'narrow', 'quiet'),
      q('___ of the students passed the exam.', 'Most', 'Much', 'Every', 'A great deal'),
      q('He suggested ___ earlier.', 'leaving', 'to leave', 'leave', 'left'),
      q('The population ___ rapidly over the last decade.', 'has grown', 'grew', 'is growing', 'will grow'),
      q('Which word introduces a contrast?', 'Although', 'Because', 'So', 'And'),
      q('“Environment” means:', 'the surroundings in which people live', 'a type of food', 'a legal document', 'a school subject'),
      q('She didn’t go out ___ the rain.', 'because of', 'because', 'although', 'so'),
      q('What is the opposite of “increase”?', 'decrease', 'expand', 'rise', 'improve'),
      q('Which word has a negative meaning?', 'harmful', 'helpful', 'useful', 'valuable'),
    ],
    [
      q('By 2030, the number of users ___.', 'will have doubled', 'doubles', 'doubled', 'has doubled'),
      q('Not only ___ the exam, but she also got the highest score.', 'did she pass', 'she passed', 'she did pass', 'passed she'),
      q('The government introduced several ___ to reduce pollution.', 'measures', 'measure', 'measured', 'measuring'),
      q('In a graph, “peaked at” means:', 'reached the highest point', 'fell sharply', 'stayed level', 'began again'),
      q('“Fluctuate” means:', 'rise and fall irregularly', 'remain constant', 'disappear', 'double'),
      q('Which is a formal linking word?', 'Furthermore', 'Plus', 'Also', 'And then'),
      q('The experiment, ___ results were surprising, was repeated.', 'whose', 'which', 'who', 'that'),
      q('“Substantial” is closest in meaning to:', 'considerable', 'minor', 'doubtful', 'brief'),
      q('Neither of the options ___ suitable.', 'is', 'are', 'were', 'be'),
      q('“To what extent do you agree?” asks for:', 'your opinion and its degree', 'a definition', 'a list', 'a story'),
      q('Scarcely had he left ___ it began to rain.', 'when', 'than', 'while', 'that'),
      q('“Mitigate” is closest in meaning to:', 'reduce the severity of', 'cause', 'increase', 'measure'),
      q('The concluding paragraph of an essay should:', 'summarise the main points', 'introduce new arguments', 'give examples only', 'ask questions only'),
      q('“Despite” is followed by:', 'a noun or an -ing form', 'a full clause with a subject', 'an infinitive', 'a past-tense verb'),
      q('“The figure remained stable” means it:', 'did not change', 'rose', 'fell', 'doubled'),
    ],
    [
      q('“Unprecedented” means:', 'never having happened before', 'very common', 'expected', 'temporary'),
      q('Were it not for her help, I ___ failed.', 'would have', 'will have', 'had', 'would'),
      q('“Ameliorate” means:', 'make better', 'worsen', 'repeat', 'ignore'),
      q('“The study corroborates earlier findings” means it:', 'supports them', 'contradicts them', 'ignores them', 'replaces them'),
      q('Which is an example of hedging?', '“This may suggest that…”', '“This proves that…”', '“Everyone knows that…”', '“It is obvious that…”'),
      q('“Ubiquitous” means:', 'present everywhere', 'rare', 'ancient', 'invisible'),
      q('So rapid ___ the change that many could not adapt.', 'was', 'were', 'is', 'be'),
      q('“Detrimental” is closest in meaning to:', 'harmful', 'beneficial', 'neutral', 'optional'),
      q('“On the one hand… on the other hand…” is used to:', 'present contrasting views', 'give an order', 'list causes', 'conclude'),
      q('“Exacerbate” means:', 'make worse', 'solve', 'explain', 'postpone'),
      q('She is said ___ the first woman to win it.', 'to have been', 'was', 'be', 'being'),
      q('“Scrutiny” means:', 'careful examination', 'a quick glance', 'agreement', 'punishment'),
      q('“The proposal was met with widespread scepticism” means people were:', 'doubtful', 'enthusiastic', 'angry', 'indifferent'),
      q('“Paraphrase” means:', 'express in different words', 'copy exactly', 'summarise in numbers', 'translate word for word'),
      q('“Notwithstanding” means:', 'despite', 'because of', 'according to', 'instead of'),
    ],
  ],
};

export class EntranceBanksLanguages1802600000000 implements MigrationInterface {
  name = 'EntranceBanksLanguages1802600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, stages] of Object.entries(BANKS)) {
      // Eski variantsiz savollar o'chmaydi, faqat testga tushmaydi.
      await queryRunner.query(
        `UPDATE "exam_questions" SET "is_active" = false WHERE "subject" = $1 AND "options" IS NULL`,
        [subject],
      );
      let position = 3000;
      for (const [stageIndex, questions] of stages.entries()) {
        for (const [index, [prompt, correct, w1, w2, w3]] of questions.entries()) {
          const correctIndex = index % 4;
          const wrong = [w1, w2, w3];
          const options = [...wrong.slice(0, correctIndex), correct, ...wrong.slice(correctIndex)];
          await queryRunner.query(
            `INSERT INTO "exam_questions" ("subject", "level", "position", "prompt", "answer", "options", "correct_index", "topic", "is_active")
             VALUES ($1, $2, $3, $4, $5, $6, $7, '', true)`,
            [subject, stageIndex + 1, position, prompt, correct, JSON.stringify(options), correctIndex],
          );
          position += 1;
        }
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, stages] of Object.entries(BANKS)) {
      const prompts = stages.flat().map((row) => row[0]);
      await queryRunner.query(`DELETE FROM "exam_questions" WHERE "subject" = $1 AND "prompt" = ANY($2::text[])`, [subject, prompts]);
      await queryRunner.query(`UPDATE "exam_questions" SET "is_active" = true WHERE "subject" = $1 AND "options" IS NULL`, [subject]);
    }
  }
}
