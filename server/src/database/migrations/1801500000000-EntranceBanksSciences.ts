import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Qabul testi (3 bosqich × 15 savol) uchun Fizika, Kimyo, Biologiya,
 * Ona tili va adabiyoti, Tarix banklari. Har savolda 4 variant; to'g'ri javob
 * o'rni savol tartibiga qarab aylantirib joylanadi (test baribir aralashtiradi).
 * Eski variantsiz savollar o'chirilmaydi, faqat faolsizlantiriladi.
 */
type Q = [prompt: string, correct: string, w1: string, w2: string, w3: string];
const q = (prompt: string, correct: string, w1: string, w2: string, w3: string): Q => [prompt, correct, w1, w2, w3];

const BANKS: Record<string, [Q[], Q[], Q[]]> = {
  Fizika: [
    [
      q('Kuch birligi qaysi?', 'Nyuton', 'Joul', 'Vatt', 'Paskal'),
      q('Tekis harakatda tezlik formulasi qaysi?', 'v = s / t', 'v = s · t', 'v = t / s', 'v = s + t'),
      q('Suv normal bosimda necha °C da qaynaydi?', '100 °C', '90 °C', '80 °C', '120 °C'),
      q('Qaysi jism yorug‘lik manbai?', 'Quyosh', 'Oy', 'Daftar', 'Oyna'),
      q('Massaning SI dagi birligi qaysi?', 'Kilogramm', 'Nyuton', 'Metr', 'Sekund'),
      q('Tovush qaysi muhitda tarqalmaydi?', 'Vakuumda', 'Suvda', 'Havoda', 'Po‘latda'),
      q('Magnit qaysi metallni tortadi?', 'Temirni', 'Misni', 'Alyuminiyni', 'Oltinni'),
      q('Uzunlikning SI dagi birligi qaysi?', 'Metr', 'Kilogramm', 'Sekund', 'Amper'),
      q('Muz necha °C da eriydi?', '0 °C', '100 °C', '−10 °C', '10 °C'),
      q('Jismni Yerga tortuvchi kuch qanday ataladi?', 'Og‘irlik (tortishish) kuchi', 'Elastiklik kuchi', 'Ishqalanish kuchi', 'Arximed kuchi'),
      q('Vaqtning SI dagi birligi qaysi?', 'Sekund', 'Soat', 'Metr', 'Gerts'),
      q('Tok kuchining birligi qaysi?', 'Amper', 'Volt', 'Om', 'Vatt'),
      q('Qaysi material elektr tokini yaxshi o‘tkazadi?', 'Mis sim', 'Rezina', 'Shisha', 'Quruq yog‘och'),
      q('1 km necha metrga teng?', '1000 m', '100 m', '10 m', '10 000 m'),
      q('Oyna yorug‘lik nurini qanday o‘zgartiradi?', 'Qaytaradi', 'Butunlay yutadi', 'Faqat o‘tkazadi', 'Qizdirib yuboradi'),
    ],
    [
      q('Zanjir qismi uchun Om qonuni qaysi?', 'I = U / R', 'I = U · R', 'I = R / U', 'I = U + R'),
      q('Bosim formulasi qaysi?', 'p = F / S', 'p = F · S', 'p = S / F', 'p = F + S'),
      q('Ishning SI dagi birligi qaysi?', 'Joul', 'Nyuton', 'Vatt', 'Paskal'),
      q('Nyutonning ikkinchi qonuni qaysi?', 'F = m · a', 'F = m / a', 'F = a / m', 'F = m + a'),
      q('Quvvat birligi qaysi?', 'Vatt', 'Joul', 'Nyuton', 'Amper'),
      q('Zichlik formulasi qaysi?', 'ρ = m / V', 'ρ = m · V', 'ρ = V / m', 'ρ = m + V'),
      q('Yorug‘likning vakuumdagi tezligi taxminan qancha?', '300 000 km/s', '3 000 km/s', '30 000 km/s', '300 km/s'),
      q('Kinetik energiya formulasi qaysi?', 'mv² / 2', 'mgh', 'mv', 'F · s'),
      q('Arximed kuchi nimaga bog‘liq?', 'Siqib chiqarilgan suyuqlik og‘irligiga', 'Jismning rangiga', 'Jismning haroratiga', 'Idish shakliga'),
      q('Qarshilik 4 Om, kuchlanish 12 V bo‘lsa, tok kuchi qancha?', '3 A', '48 A', '8 A', '0,33 A'),
      q('Ketma-ket ulangan ikki o‘tkazgichning umumiy qarshiligi qancha?', 'R₁ + R₂', '1 / (R₁ + R₂)', 'R₁ · R₂', 'R₁ − R₂'),
      q('Tezlanishning birligi qaysi?', 'm/s²', 'm/s', 'N', 'J'),
      q('Chastotaning birligi qaysi?', 'Gerts', 'Vatt', 'Tesla', 'Om'),
      q('Jism 5 m/s tezlik bilan 10 s harakatlansa, qancha yo‘l bosadi?', '50 m', '2 m', '15 m', '0,5 m'),
      q('Quyidagilardan qaysi biri yorug‘likning sinishiga misol?', 'Suvdagi cho‘pning singandek ko‘rinishi', 'Oyning fazalari', 'Chaqmoq', 'Magnitning tortishi'),
    ],
    [
      q('Fotoeffekt hodisasini tushuntirib bergan olim kim?', 'Albert Eynshteyn', 'Isaak Nyuton', 'Galileo Galiley', 'Georg Om'),
      q('Termodinamikaning birinchi qonuni nimani ifodalaydi?', 'Energiyaning saqlanish qonunini', 'Butun olam tortishish qonunini', 'Arximed qonunini', 'Om qonunini'),
      q('Erkin tushish tezlanishi Yer sirtida taxminan qancha?', '9,8 m/s²', '98 m/s²', '0,98 m/s²', '1 m/s²'),
      q('Elektr sig‘imning birligi qaysi?', 'Farad', 'Genri', 'Tesla', 'Veber'),
      q('Induktivlikning birligi qaysi?', 'Genri', 'Farad', 'Om', 'Kulon'),
      q('Elektromagnit induksiya hodisasini kashf etgan olim kim?', 'Maykl Faradey', 'Georg Om', 'Andre Amper', 'Sharl Kulon'),
      q('Yarim yemirilish davri nima?', 'Radioaktiv yadrolarning yarmi yemiriladigan vaqt', 'Barcha yadrolar yemiriladigan vaqt', 'Yadro hosil bo‘lish vaqti', 'Nurlanish tugash vaqti'),
      q('Gaz izotermik jarayonda (T = const) p · V ko‘paytma qanday bo‘ladi?', 'O‘zgarmas', 'Ortadi', 'Kamayadi', 'Nolga teng'),
      q('Aylana bo‘ylab tekis harakatlanayotgan jismning tezlanishi qayerga yo‘nalgan?', 'Aylana markaziga', 'Urinma bo‘ylab', 'Markazdan tashqariga', 'Tezlanish nolga teng'),
      q('Matematik mayatnik tebranish davri formulasi qaysi?', 'T = 2π√(l / g)', 'T = 2π√(g / l)', 'T = 2π · l · g', 'T = l / g'),
      q('Eng yuqori nuqtada vertikal yuqoriga otilgan jismning tezligi qancha?', 'Nolga teng', 'Eng katta qiymatda', 'Boshlang‘ich tezlikka teng', 'Cheksiz'),
      q('E = mc² formulasi kimga tegishli?', 'Albert Eynshteyn', 'Isaak Nyuton', 'Nils Bor', 'Maks Plank'),
      q('Transformator nimani o‘zgartiradi?', 'O‘zgaruvchan tok kuchlanishini', 'O‘zgarmas tok chastotasini', 'Magnit zichligini', 'Haroratni'),
      q('Atom yadrosi qanday zarralardan tuzilgan?', 'Proton va neytronlardan', 'Proton va elektronlardan', 'Neytron va elektronlardan', 'Faqat protonlardan'),
      q('Yorug‘likning to‘lqin uzunligi qanday birliklarda o‘lchanadi?', 'Metr (nanometr, mikrometr)', 'Gerts', 'Joul', 'Vatt'),
    ],
  ],
  Kimyo: [
    [
      q('Suvning kimyoviy formulasi qaysi?', 'H₂O', 'CO₂', 'NaCl', 'O₂'),
      q('Havoda eng ko‘p uchraydigan gaz qaysi?', 'Azot', 'Kislorod', 'Karbonat angidrid', 'Vodorod'),
      q('Osh tuzining formulasi qaysi?', 'NaCl', 'KCl', 'CaCO₃', 'HCl'),
      q('Kislorodning kimyoviy belgisi qaysi?', 'O', 'Ox', 'Ks', 'Oz'),
      q('Nafas olganda organizm qaysi gazni yutadi?', 'Kislorod', 'Azot', 'Vodorod', 'Geliy'),
      q('Temirning kimyoviy belgisi qaysi?', 'Fe', 'Te', 'Ir', 'F'),
      q('Quyidagilardan qaysi biri metall?', 'Mis', 'Oltingugurt', 'Uglerod', 'Kislorod'),
      q('Oddiy sharoitda qaysi modda gaz holatida bo‘ladi?', 'Vodorod', 'Temir', 'Osh tuzi', 'Shakar'),
      q('Suv necha °C da muzlaydi?', '0 °C', '10 °C', '−10 °C', '100 °C'),
      q('Karbonat angidridning formulasi qaysi?', 'CO₂', 'CO', 'CH₄', 'C₂H₂'),
      q('Au belgisi qaysi elementga tegishli?', 'Oltin', 'Kumush', 'Alyuminiy', 'Argon'),
      q('Quyidagilardan qaysi biri kimyoviy hodisa?', 'Temirning zanglashi', 'Muzning erishi', 'Suvning bug‘lanishi', 'Shishaning sinishi'),
      q('Quyidagilardan qaysi biri oddiy modda?', 'Kislorod', 'Suv', 'Osh tuzi', 'Karbonat angidrid'),
      q('Vodorodning kimyoviy belgisi qaysi?', 'H', 'V', 'Hy', 'Vo'),
      q('Eng yengil gaz qaysi?', 'Vodorod', 'Kislorod', 'Azot', 'Xlor'),
    ],
    [
      q('Natriy gidroksid qaysi birikmalar sinfiga kiradi?', 'Asoslar', 'Kislotalar', 'Tuzlar', 'Oksidlar'),
      q('H₂SO₄ ning nomi qaysi?', 'Sulfat kislota', 'Xlorid kislota', 'Nitrat kislota', 'Karbonat kislota'),
      q('Davriy jadvalda elementlar qaysi tartibda joylashgan?', 'Atom raqami (yadro zaryadi) ortib borishi bo‘yicha', 'Alifbo tartibida', 'Rangi bo‘yicha', 'Zichligi bo‘yicha'),
      q('Kislotali muhitda ko‘k lakmus qanday rangga kiradi?', 'Qizil', 'Ko‘k', 'Yashil', 'Rangsiz'),
      q('pH = 7 bo‘lgan muhit qanday?', 'Neytral', 'Kislotali', 'Ishqoriy', 'Kuchli kislotali'),
      q('Natriyning birikmalaridagi valentligi qancha?', 'I', 'II', 'III', 'IV'),
      q('Suvning molyar massasi qancha?', '18 g/mol', '16 g/mol', '20 g/mol', '10 g/mol'),
      q('Quyidagilardan qaysi biri neytrallanish reaksiyasi?', 'HCl + NaOH → NaCl + H₂O', '2H₂ + O₂ → 2H₂O', 'CaCO₃ → CaO + CO₂', 'Fe + S → FeS'),
      q('Alyuminiyning kimyoviy belgisi qaysi?', 'Al', 'A', 'Am', 'Au'),
      q('Metan molekulasida uglerodning valentligi qancha?', 'IV', 'II', 'III', 'I'),
      q('Yonishni qo‘llab-quvvatlaydigan gaz qaysi?', 'Kislorod', 'Azot', 'Karbonat angidrid', 'Argon'),
      q('NaCl da qanday kimyoviy bog‘lanish bor?', 'Ion bog‘lanish', 'Kovalent qutbsiz bog‘lanish', 'Metall bog‘lanish', 'Vodorod bog‘lanish'),
      q('1 mol moddada nechta zarra bo‘ladi?', '6,02 · 10²³', '3,01 · 10²³', '6,02 · 10²⁰', '1,2 · 10²⁴'),
      q('Quyidagilardan qaysi biri kislota?', 'HNO₃', 'KOH', 'NaCl', 'CaO'),
      q('So‘ndirilmagan ohakning formulasi qaysi?', 'CaO', 'Ca(OH)₂', 'CaCO₃', 'CaCl₂'),
    ],
    [
      q('Metanning formulasi qaysi?', 'CH₄', 'C₂H₆', 'C₂H₄', 'C₆H₆'),
      q('Etilenning formulasi qaysi?', 'C₂H₄', 'C₂H₆', 'C₂H₂', 'CH₄'),
      q('Benzolning formulasi qaysi?', 'C₆H₆', 'C₆H₁₂', 'C₅H₁₀', 'C₂H₂'),
      q('Elektrolitik dissotsiatsiya nazariyasini kim yaratgan?', 'Svante Arrenius', 'Dmitriy Mendeleyev', 'Antuan Lavuazye', 'Nils Bor'),
      q('0,1 M HCl eritmasining pH qiymati taxminan qancha?', '1', '7', '13', '0,1'),
      q('Oksidlanish-qaytarilish reaksiyasida oksidlovchi elektronlarni nima qiladi?', 'Qabul qiladi', 'Beradi', 'Neytronga aylantiradi', 'O‘zgartirmaydi'),
      q('Harorat ortganda reaksiya tezligi odatda qanday o‘zgaradi?', 'Ortadi', 'Kamayadi', 'O‘zgarmaydi', 'Nolga teng bo‘ladi'),
      q('Etil spirtining formulasi qaysi?', 'C₂H₅OH', 'CH₃OH', 'CH₃COOH', 'C₃H₇OH'),
      q('Sirka kislotaning formulasi qaysi?', 'CH₃COOH', 'HCOOH', 'C₂H₅OH', 'CH₃CHO'),
      q('Le Shatelye prinsipi nimaga taalluqli?', 'Kimyoviy muvozanatning siljishiga', 'Gaz zichligiga', 'Kristall panjaraga', 'Elektrolizga'),
      q('Alkanlarning umumiy formulasi qaysi?', 'CₙH₂ₙ₊₂', 'CₙH₂ₙ', 'CₙH₂ₙ₋₂', 'CₙHₙ'),
      q('Elektroliz paytida katodda qanday jarayon ketadi?', 'Qaytarilish', 'Oksidlanish', 'Neytrallanish', 'Yonish'),
      q('Qizdirilgan mis(II) oksid vodorod bilan reaksiyaga kirishsa, nima hosil bo‘ladi?', 'Mis va suv', 'Mis(II) gidroksid', 'Mis xlorid', 'Kislorod'),
      q('Eng yuqori elektrmanfiylikka ega element qaysi?', 'Ftor', 'Kislorod', 'Xlor', 'Natriy'),
      q('Glyukozaning molekulyar formulasi qaysi?', 'C₆H₁₂O₆', 'C₁₂H₂₂O₁₁', 'C₆H₁₀O₅', 'C₂H₅OH'),
    ],
  ],
  Biologiya: [
    [
      q('O‘simliklar fotosintezda qaysi gazni yutadi?', 'Karbonat angidrid', 'Kislorod', 'Azot', 'Vodorod'),
      q('Inson yuragi nechta kameradan iborat?', 'To‘rtta', 'Ikkita', 'Uchta', 'Beshta'),
      q('Hujayraning boshqaruv markazi qaysi?', 'Yadro', 'Mitoxondriya', 'Vakuola', 'Hujayra po‘sti'),
      q('Kattalar skeletida suyaklar soni taxminan nechta?', '206', '106', '306', '56'),
      q('Quyidagilardan qaysi biri umurtqali hayvon?', 'Baliq', 'Chigirtka', 'Yomg‘ir chuvalchangi', 'Meduza'),
      q('Qaysi organ nafas olish tizimiga kiradi?', 'O‘pka', 'Jigar', 'Buyrak', 'Oshqozon'),
      q('O‘simlik ildizining asosiy vazifasi nima?', 'Suv va mineral moddalarni so‘rish', 'Fotosintez qilish', 'Urug‘ hosil qilish', 'Gul ochish'),
      q('Quyidagilardan qaysi biri sutemizuvchi?', 'Kit', 'Baliq', 'Qurbaqa', 'Ilon'),
      q('Hasharotlarning nechta oyog‘i bor?', 'Oltita', 'To‘rtta', 'Sakkizta', 'O‘nta'),
      q('Odamda asosiy qon guruhlari nechta?', 'To‘rtta', 'Ikkita', 'Uchta', 'Oltita'),
      q('Ovqat hazm qilish qaysi organdan boshlanadi?', 'Og‘iz bo‘shlig‘idan', 'Oshqozondan', 'Ichakdan', 'Qizilo‘ngachdan'),
      q('Quruqlikdagi eng yirik hayvon qaysi?', 'Fil', 'Jirafa', 'Ayiq', 'Burgut'),
      q('Quyosh nuri ta’sirida terida qaysi vitamin hosil bo‘ladi?', 'D vitamini', 'C vitamini', 'A vitamini', 'B vitamini'),
      q('Qurbaqa qaysi sinfga kiradi?', 'Amfibiyalar (suvda va quruqlikda yashovchilar)', 'Sudralib yuruvchilar', 'Baliqlar', 'Qushlar'),
      q('Kunduzi o‘simliklar atmosferaga qaysi gazni chiqaradi?', 'Kislorod', 'Karbonat angidrid', 'Azot', 'Metan'),
    ],
    [
      q('DNK molekulasi nimani saqlaydi?', 'Irsiy axborotni', 'Energiyani', 'Vitaminlarni', 'Suvni'),
      q('Mitoxondriyaning asosiy vazifasi nima?', 'Energiya (ATF) hosil qilish', 'Fotosintez', 'Hujayra bo‘linishini boshqarish', 'Suvni saqlash'),
      q('Gregor Mendel qaysi o‘simlik ustida tajriba o‘tkazgan?', 'No‘xat', 'Bug‘doy', 'Makkajo‘xori', 'Kartoshka'),
      q('Insulin qaysi bezda ishlab chiqariladi?', 'Oshqozon osti bezida', 'Qalqonsimon bezda', 'Jigarda', 'Buyrak usti bezida'),
      q('Hujayra nafasi asosan qayerda kechadi?', 'Mitoxondriyada', 'Yadroda', 'Ribosomada', 'Xloroplastda'),
      q('Evolyutsiya nazariyasini yaratgan olim kim?', 'Charlz Darvin', 'Lui Paster', 'Gregor Mendel', 'Karl Linney'),
      q('Qonning qizil rangi nimaga bog‘liq?', 'Gemoglobinga', 'Xlorofillga', 'Insulinga', 'Plazmaga'),
      q('Fotosintez hujayraning qaysi qismida kechadi?', 'Xloroplastda', 'Mitoxondriyada', 'Yadroda', 'Vakuolada'),
      q('Oziq zanjirining boshida kimlar turadi?', 'Ishlab chiqaruvchilar (o‘simliklar)', 'Yirtqichlar', 'Parchalovchilar', 'O‘txo‘rlar'),
      q('Quyidagilardan qaysi biri prokariot organizm?', 'Bakteriya', 'Zamburug‘', 'O‘simlik', 'Hayvon'),
      q('Odam tana hujayralarida nechta xromosoma bor?', '46', '23', '44', '48'),
      q('Gormonlar qayerda hosil bo‘ladi?', 'Ichki sekretsiya bezlarida', 'Suyaklarda', 'Muskullarda', 'Terida'),
      q('Nerv tizimining asosiy hujayrasi qanday ataladi?', 'Neyron', 'Eritrotsit', 'Leykotsit', 'Trombotsit'),
      q('Qaysi qon hujayralari kasallik qo‘zg‘atuvchilarga qarshi kurashadi?', 'Leykotsitlar', 'Eritrotsitlar', 'Trombotsitlar', 'Plazma'),
      q('Biologiyada “tur” nima?', 'O‘zaro chatishib, unumli nasl beradigan organizmlar guruhi', 'Bir joyda yashovchi hayvonlar', 'Bir xil rangdagi o‘simliklar', 'Bir oiladagi avlodlar'),
    ],
    [
      q('Aa × Aa chatishtirishda (to‘liq dominantlik) fenotip bo‘yicha nisbat qanday?', '3 : 1', '1 : 1', '1 : 2 : 1', '9 : 3 : 3 : 1'),
      q('Translyatsiya jarayonida nima sodir bo‘ladi?', 'Oqsil sintezlanadi', 'DNK ikki hissa ko‘payadi', 'RNK sintezlanadi', 'Hujayra bo‘linadi'),
      q('Krebs sikli hujayraning qaysi qismida kechadi?', 'Mitoxondriyada', 'Yadroda', 'Ribosomada', 'Golji apparatida'),
      q('Mitoz natijasida nima hosil bo‘ladi?', 'Genetik jihatdan bir xil ikkita hujayra', 'Xromosomasi yarmi bo‘lgan to‘rtta hujayra', 'Bitta yirik hujayra', 'Uchta hujayra'),
      q('Meyoz natijasida nima hosil bo‘ladi?', 'Xromosoma soni ikki marta kamaygan jinsiy hujayralar', 'Xromosoma soni oshgan hujayralar', 'Ikkita aynan bir xil tana hujayrasi', 'Hujayraning nobud bo‘lishi'),
      q('ATF ning asosiy vazifasi nima?', 'Energiya tashish va saqlash', 'Irsiy axborotni saqlash', 'Himoya', 'Gaz almashinuvi'),
      q('Fermentlar nima?', 'Biologik katalizatorlar', 'Vitaminlar', 'Gormonlar', 'Yog‘lar'),
      q('Ribosomalarning vazifasi nima?', 'Oqsil sintezi', 'Fotosintez', 'Energiya hosil qilish', 'Ovqat hazm qilish'),
      q('Gemofiliya qanday meros bo‘lib o‘tadi?', 'Jinsga bog‘liq retsessiv', 'Autosom dominant', 'Sitoplazmatik', 'Poligen'),
      q('Biosfera haqidagi ta’limotni rivojlantirgan olim kim?', 'Vladimir Vernadskiy', 'Charlz Darvin', 'Gregor Mendel', 'Ivan Pavlov'),
      q('Shartli reflekslarni o‘rgangan olim kim?', 'Ivan Pavlov', 'Lui Paster', 'Karl Linney', 'Gregor Mendel'),
      q('Quyidagilardan qaysi biri simbioz (o‘zaro foydali birgalikda yashash) ga misol?', 'Mikoriza (zamburug‘ va o‘simlik ildizi)', 'Parazitizm', 'Raqobat', 'Yirtqichlik'),
      q('Fotosintezning yorug‘lik fazasida nima hosil bo‘ladi?', 'ATF va kislorod', 'Glyukoza', 'Kraxmal', 'Oqsil'),
      q('Populyatsiya nima?', 'Bir tur individlarining ma’lum hududdagi guruhi', 'Turli turlar yig‘indisi', 'Bitta organizm', 'Barcha tirik mavjudotlar'),
      q('Antitana nima?', 'Qo‘zg‘atuvchiga qarshi hosil bo‘ladigan immun oqsil', 'Vitamin', 'Gormon', 'Ferment'),
    ],
  ],
  'Ona tili va adabiyoti': [
    [
      q('Quyidagilardan qaysi biri ot so‘z turkumiga kiradi?', 'Kitob', 'Chiroyli', 'Yozmoq', 'Tez'),
      q('“Bahor” so‘zining ko‘plik shakli qaysi?', 'Bahorlar', 'Bahorning', 'Bahorda', 'Bahordan'),
      q('Sifat qaysi so‘roqqa javob beradi?', 'Qanday?', 'Kim?', 'Nima qildi?', 'Nechta?'),
      q('O‘zbek alifbosida nechta unli harf bor?', 'Oltita', 'Beshta', 'Sakkizta', 'O‘nta'),
      q('Qaysi qatorda faqat fe’llar berilgan?', 'Yozdi, o‘qidi, keldi', 'Uy, bog‘, yo‘l', 'Katta, kichik, yaxshi', 'Bir, ikki, uch'),
      q('“Ona” so‘zining sinonimi qaysi?', 'Volida', 'Ota', 'Farzand', 'Qiz'),
      q('“Katta” so‘zining antonimi qaysi?', 'Kichik', 'Uzun', 'Baland', 'Keng'),
      q('Darak gap oxiriga qaysi tinish belgisi qo‘yiladi?', 'Nuqta', 'Vergul', 'Tire', 'Ikki nuqta'),
      q('“Daraxt” so‘zi qaysi so‘roqqa javob beradi?', 'Nima?', 'Kim?', 'Qanday?', 'Qachon?'),
      q('Qaysi so‘z to‘g‘ri yozilgan?', 'Maktab', 'Maktap', 'Makktab', 'Maktabb'),
      q('“Kitob” so‘zi nechta bo‘g‘indan iborat?', 'Ikkita', 'Bitta', 'Uchta', 'To‘rtta'),
      q('Navro‘z qaysi fasl bayrami?', 'Bahor', 'Yoz', 'Kuz', 'Qish'),
      q('Quyidagi so‘zlardan qaysi birida egalik qo‘shimchasi bor?', 'Kitobim', 'Kitoblar', 'Kitobda', 'Kitobchi'),
      q('Alisher Navoiy qaysi asrda yashagan?', 'XV asr', 'XIX asr', 'XII asr', 'XX asr'),
      q('Qaysi so‘z qo‘shma so‘z?', 'Gulkaram', 'Kitob', 'Maktab', 'Daraxt'),
    ],
    [
      q('O‘zbek tilida nechta kelishik bor?', 'Oltita', 'Beshta', 'Yettita', 'To‘rtta'),
      q('“Kitobni” so‘zidagi -ni qo‘shimchasi qaysi kelishik shakli?', 'Tushum kelishigi', 'Qaratqich kelishigi', 'Jo‘nalish kelishigi', 'O‘rin-payt kelishigi'),
      q('Fe’lning zamon shakllari qaysilar?', 'O‘tgan, hozirgi, kelasi zamon', 'Bosh, qaratqich, tushum', 'Birlik va ko‘plik', 'Ega va kesim'),
      q('Gapning bosh bo‘laklari qaysilar?', 'Ega va kesim', 'To‘ldiruvchi va hol', 'Aniqlovchi va hol', 'Ega va to‘ldiruvchi'),
      q('“Quyosh nur sochdi” gapida ega qaysi?', 'Quyosh', 'Nur', 'Sochdi', 'Ega yo‘q'),
      q('Qaysi birikmada so‘z ko‘chma ma’noda qo‘llangan?', 'Oltin qo‘l usta', 'Oltin uzuk', 'Oltin tanga', 'Oltin kon'),
      q('“Yaxshi” sifatining qiyosiy darajasi qaysi?', 'Yaxshiroq', 'Eng yaxshi', 'Yaxshigina', 'Juda yaxshi'),
      q('Sifatdosh yasovchi qo‘shimcha qaysi?', '-gan', '-dim', '-lar', '-lik'),
      q('“Oltin kuz” birikmasida “oltin” so‘zi qaysi gap bo‘lagi?', 'Aniqlovchi', 'Ega', 'Kesim', 'Hol'),
      q('Quyidagilardan qaysi biri so‘roq gap?', 'Bugun kimning navbati?', 'Bugun yomg‘ir yog‘di.', 'Qani, tez bo‘ling!', 'Bugun havo issiq edi.'),
      q('Quyidagilardan qaysi biri undov gap?', 'Qanday go‘zal bahor!', 'Bahor keldi.', 'Bahor keldimi?', 'Bahor kelgan edi.'),
      q('Qaysi juftlik omonim?', 'O‘t (olov) — o‘t (o‘simlik)', 'Katta — kichik', 'Ona — volida', 'Yaxshi — a’lo'),
      q('“Xamsa” asarining muallifi kim?', 'Alisher Navoiy', 'Abdulla Qodiriy', 'Cho‘lpon', 'Furqat'),
      q('“O‘tkan kunlar” romanining muallifi kim?', 'Abdulla Qodiriy', 'Cho‘lpon', 'Oybek', 'G‘afur G‘ulom'),
      q('Quyidagilardan qaysi biri sifat?', 'Chiroyli', 'Kitob', 'Yugurmoq', 'Uch'),
    ],
    [
      q('“Boburnoma” asarining muallifi kim?', 'Zahiriddin Muhammad Bobur', 'Alisher Navoiy', 'Mirzo Ulug‘bek', 'Abdurauf Fitrat'),
      q('“Kecha va kunduz” romanining muallifi kim?', 'Cho‘lpon', 'Abdulla Qodiriy', 'Oybek', 'Abdulla Qahhor'),
      q('“Navoiy” romanining muallifi kim?', 'Oybek', 'Abdulla Qodiriy', 'Cho‘lpon', 'G‘afur G‘ulom'),
      q('“Mehrobdan chayon” romanining muallifi kim?', 'Abdulla Qodiriy', 'Cho‘lpon', 'Hamza', 'Oybek'),
      q('Qofiya nima?', 'She’r misralari oxiridagi uyg‘un tovushlar', 'Misralar soni', 'Asarning mavzusi', 'Muallif nomi'),
      q('Epitet nima?', 'Badiiy sifatlash', 'Qiyoslash', 'Bo‘rttirish', 'Jonlantirish'),
      q('Mubolag‘a nima?', 'Bo‘rttirish', 'Kichraytirish', 'Jonlantirish', 'O‘xshatish'),
      q('Tashbeh nima?', 'O‘xshatish', 'Jonlantirish', 'Bo‘rttirish', 'Qaytarish'),
      q('Quyidagilardan qaysi biri murakkab gap turi?', 'Ergash gapli qo‘shma gap', 'Sodda yig‘iq gap', 'Undalma', 'Kirish so‘z'),
      q('Ravish nimani bildiradi?', 'Harakat yoki belgining belgisini', 'Predmet nomini', 'Sonni', 'Shaxsni'),
      q('Navoiyning “Xamsa”si nechta dostondan iborat?', 'Beshta', 'Uchta', 'Yettita', 'To‘rtta'),
      q('Rasmiy uslubga qaysi hujjat misol bo‘ladi?', 'Ariza', 'G‘azal', 'Ertak', 'Hikoya'),
      q('Quyidagilardan qaysi asar Alisher Navoiyga tegishli?', 'Farhod va Shirin', 'O‘tkan kunlar', 'Kecha va kunduz', 'Sarob'),
      q('Qaysi juftlik antonim?', 'Mehr — qahr', 'Ko‘z — nigoh', 'Yurak — dil', 'Orzu — xayol'),
      q('Alisher Navoiy qaysi shaharda tug‘ilgan?', 'Hirot', 'Samarqand', 'Buxoro', 'Toshkent'),
    ],
  ],
  Tarix: [
    [
      q('O‘zbekiston Mustaqillik kuni qachon nishonlanadi?', '1 sentyabr', '9 may', '21 mart', '8 dekabr'),
      q('O‘zbekiston poytaxti qaysi shahar?', 'Toshkent', 'Samarqand', 'Buxoro', 'Xiva'),
      q('Amir Temur qaysi shaharda tug‘ilgan?', 'Kesh (Shahrisabz)', 'Samarqand', 'Buxoro', 'Toshkent'),
      q('Mirzo Ulug‘bek kim bo‘lgan?', 'Astronom olim va hukmdor', 'Shoir', 'Savdogar', 'Rassom'),
      q('Buyuk Ipak yo‘li nima?', 'Sharq va G‘arbni bog‘lagan savdo yo‘llari tizimi', 'Daryo nomi', 'Tog‘ tizmasi', 'Bitta shahar'),
      q('O‘zbekiston Konstitutsiyasi kuni qachon nishonlanadi?', '8 dekabr', '1 sentyabr', '21 mart', '9 may'),
      q('Navro‘z bayrami qachon nishonlanadi?', '21 mart', '1 yanvar', '8 mart', '1 may'),
      q('Ibn Sino qaysi sohada mashhur bo‘lgan?', 'Tibbiyot', 'Me’morchilik', 'Harbiy ish', 'Dehqonchilik'),
      q('Al-Xorazmiy qaysi fan rivojiga katta hissa qo‘shgan?', 'Algebra', 'Kimyo', 'Biologiya', 'Geografiya'),
      q('Samarqanddagi mashhur me’moriy majmua qaysi?', 'Registon', 'Chorsu', 'Minor', 'Ark'),
      q('O‘zbekiston Respublikasining birinchi Prezidenti kim?', 'Islom Karimov', 'Shavkat Mirziyoyev', 'Abdulla Oripov', 'Sharof Rashidov'),
      q('Xiva shahri qaysi viloyatda joylashgan?', 'Xorazm viloyati', 'Buxoro viloyati', 'Samarqand viloyati', 'Navoiy viloyati'),
      q('O‘zbekiston qaysi qit’ada joylashgan?', 'Osiyo', 'Yevropa', 'Afrika', 'Avstraliya'),
      q('Tarix fani nimani o‘rganadi?', 'Insoniyat o‘tmishini', 'Yulduzlarni', 'Hayvonlarni', 'Tuproqni'),
      q('Ibtidoiy odamlar qurollarni asosan nimadan yasagan?', 'Toshdan', 'Temirdan', 'Plastmassadan', 'Shishadan'),
    ],
    [
      q('Amir Temur davlatining poytaxti qaysi shahar edi?', 'Samarqand', 'Buxoro', 'Hirot', 'Toshkent'),
      q('Temuriylar saltanatiga kim asos solgan?', 'Amir Temur', 'Bobur', 'Mirzo Ulug‘bek', 'Shayboniyxon'),
      q('Buxoro amirligi qaysi yilda tugatilgan?', '1920', '1868', '1991', '1917'),
      q('Turkiston general-gubernatorligi qaysi yilda tuzilgan?', '1867', '1917', '1991', '1850'),
      q('O‘zbekiston SSR qaysi yilda tashkil topgan?', '1924', '1917', '1936', '1941'),
      q('Ikkinchi jahon urushi qaysi yilda boshlangan?', '1939', '1914', '1941', '1945'),
      q('Beruniyning mashhur asarlaridan biri qaysi?', '“Hindiston”', '“Boburnoma”', '“Xamsa”', '“Zafarnoma”'),
      q('Bobur qaysi davlatga asos solgan?', 'Boburiylar (Hindiston)', 'Temuriylar', 'Safaviylar', 'Usmoniylar'),
      q('O‘zbekiston Konstitutsiyasi qaysi yilda qabul qilingan?', '1992', '1991', '1995', '2000'),
      q('Xorazmshohlar davlatiga qaysi bosqinchi zarba bergan?', 'Chingizxon', 'Iskandar Zulqarnayn', 'Amir Temur', 'Arab xalifaligi'),
      q('Iskandar Zulqarnayn Markaziy Osiyoga qaysi davrda kelgan?', 'Miloddan avvalgi IV asrda', 'Milodiy X asrda', 'Milodiy XV asrda', 'Miloddan avvalgi X asrda'),
      q('Qo‘qon xonligining poytaxti qaysi shahar edi?', 'Qo‘qon', 'Xiva', 'Buxoro', 'Toshkent'),
      q('Jadidchilik harakatining asosiy maqsadi nima edi?', 'Yangi usul maktablari va ma’rifatni tarqatish', 'Savdoni kengaytirish', 'Harbiy yurishlar qilish', 'Yangi shaharlar qurish'),
      q('“Qutadg‘u bilig” asarining muallifi kim?', 'Yusuf Xos Hojib', 'Mahmud Qoshg‘ariy', 'Alisher Navoiy', 'Zahiriddin Bobur'),
      q('Ulug‘bek rasadxonasi qaysi shaharda qurilgan?', 'Samarqand', 'Buxoro', 'Toshkent', 'Xiva'),
    ],
    [
      q('Buyuk Fransuz inqilobi qaysi yilda boshlangan?', '1789', '1776', '1812', '1848'),
      q('Birinchi jahon urushi qaysi yillarda bo‘lgan?', '1914–1918', '1939–1945', '1904–1905', '1950–1953'),
      q('SSSR qaysi yilda tarqalib ketdi?', '1991', '1985', '1989', '1993'),
      q('Amir Temur qaysi yilda vafot etgan?', '1405', '1370', '1426', '1500'),
      q('Amir Temur qaysi yilda taxtga chiqqan?', '1370', '1405', '1336', '1388'),
      q('Amir Temur Oltin O‘rda xoni To‘xtamishni qaysi yilda hal qiluvchi jangda yengdi?', '1395', '1370', '1402', '1380'),
      q('Amir Temur Angor jangida Boyazid qo‘shinini qaysi yilda mag‘lub qildi?', '1402', '1395', '1370', '1405'),
      q('Shayboniylar davlatiga kim asos solgan?', 'Muhammad Shayboniyxon', 'Zahiriddin Bobur', 'Amir Temur', 'Abulxayrxon'),
      q('O‘zbekiston BMT a’zoligiga qaysi yilda qabul qilingan?', '1992', '1991', '1995', '1997'),
      q('O‘zbekistonda milliy valyuta — so‘m qaysi yilda muomalaga kiritilgan?', '1994', '1991', '1996', '2000'),
      q('Sharq Renessansi (Ilk Uyg‘onish) davri qaysi asrlarni qamrab oladi?', 'IX–XII asrlar', 'XX asr', 'V asr', 'XVIII asr'),
      q('Buyuk Ipak yo‘lining ochilishida muhim rol o‘ynagan Xitoy elchisi kim?', 'Chjan Szyan', 'Marko Polo', 'Xristofor Kolumb', 'Vasko da Gama'),
      q('Zardushtiylikning muqaddas kitobi qaysi?', 'Avesto', 'Qur’on', 'Injil', 'Veda'),
      q('Arablarning Movarounnahrga yurishlari qaysi asrlarda bo‘lgan?', 'VII–VIII asrlarda', 'XV asrda', 'III asrda', 'XIII asrda'),
      q('“Temur tuzuklari” nima?', 'Davlat boshqaruvi va harbiy qoidalar to‘plami', 'She’riy to‘plam', 'Sayohatnoma', 'Tibbiyot kitobi'),
    ],
  ],
};

export class EntranceBanksSciences1801500000000 implements MigrationInterface {
  name = 'EntranceBanksSciences1801500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [subject, stages] of Object.entries(BANKS)) {
      // Eski variantsiz savollar o'chmaydi, faqat testga tushmaydi.
      await queryRunner.query(
        `UPDATE "exam_questions" SET "is_active" = false WHERE "subject" = $1 AND "options" IS NULL`,
        [subject],
      );
      let position = 2000;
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
