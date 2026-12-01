export type ExamQuestion = {
	id: number
	prompt: string
	choices: string[]
	answerIndex: number
}

type QuestionSeed = [prompt: string, answer: string]
type DifficultySet = { easy: QuestionSeed[]; medium: QuestionSeed[]; hard: QuestionSeed[] }

export const SUBJECT_QUESTIONS: Record<string, DifficultySet> = {
	'Ona tili va adabiyoti': {
		easy: [
			['“Kitobni” so‘zidagi -ni qaysi kelishik qo‘shimchasi?', 'Tushum kelishigi'], ['Qaysi qatorda faqat sifatlar bor?', 'Go‘zal, baland, aqlli'], ['“Vatan sajdagoh kabi muqaddas” jumlasidagi badiiy vosita?', 'O‘xshatish'], ['“Daraxtlar” so‘zidagi -lar nimani bildiradi?', 'Ko‘plik'], ['“Maktabga” so‘zidagi -ga qaysi kelishikni bildiradi?', 'Jo‘nalish kelishigi'], ['Qaysi biri fe’l?', 'Yugurdi'], ['“Katta” so‘zining zid ma’nosi?', 'Kichik'], ['Gapning bosh harf bilan yoziladigan qismi?', 'Birinchi so‘z'], ['“Tez” so‘ziga ma’nodosh so‘z?', 'Chaqqon'], ['“Men kitob o‘qidim” gapidagi kesim?', 'O‘qidim'],
		],
		medium: [
			['“O‘quvchilar kutubxonada kitob o‘qishdi” gapidagi ega?', 'O‘quvchilar'], ['Qaysi qo‘shma so‘z imlo jihatdan to‘g‘ri?', 'Qo‘lqop'], ['“Yozuvchi” so‘zi qaysi so‘z turkumidan yasalgan?', 'Fe’ldan'], ['“Ona va bola keldi” gapida bog‘lovchi qaysi?', 'Va'], ['“Yashil bog‘” birikmasida hokim so‘z?', 'Bog‘'], ['Qaysi gap so‘roq gap?', 'Siz bugun kelasizmi?'], ['“Ko‘z qorachig‘idek asramoq” iborasi ma’nosi?', 'Ehtiyotlab asramoq'], ['“Kitobxonlik” so‘zidagi -lik qo‘shimchasi qanday ma’no qo‘shgan?', 'Mavhum ot yasagan'], ['Qaysi so‘z ravish?', 'Sekin'], ['“Bahor keldi, gullar ochildi” gaplari qanday bog‘langan?', 'Ohang bilan'],
		],
		hard: [
			['“Mehnat qilgan elda aziz” maqolidagi sifatdosh?', 'Qilgan'], ['“U kelgach, dars boshlandi” gapidagi ravishdosh?', 'Kelgach'], ['“Oq oltin” birikmasi paxtani anglatsa, bu qaysi ko‘chim?', 'Metonimiya'], ['Qaysi gapda undalma bor?', 'Aziz do‘stim, xat yoz.'], ['“Yuragi tog‘dek ko‘tarildi” jumlasidagi vosita?', 'O‘xshatish'], ['“Kitobni o‘quvchiga berdim” gapidagi vositali to‘ldiruvchi?', 'O‘quvchiga'], ['Qaysi so‘z yasama sifat?', 'Serhosil'], ['“Na..., na...” qanday bog‘lovchi?', 'Takroriy inkor bog‘lovchisi'], ['Qaysi gap ergashgan qo‘shma gap?', 'Agar vaqt topsam, siznikiga boraman.'], ['“Sokin tun” birikmasida aniqlovchi?', 'Sokin'],
		],
	},
	'Fizika': {
		easy: [
			['Kuchning SI birligi?', 'Nyuton'], ['Tezlikni topish formulasi?', 'v = s / t'], ['Massaning SI birligi?', 'Kilogramm'], ['Suvning qaynash harorati normal bosimda?', '100 °C'], ['Elektr toki kuchining birligi?', 'Amper'], ['Ishning SI birligi?', 'Joul'], ['Yorug‘lik qaysi muhitda eng tez tarqaladi?', 'Vakuumda'], ['Jismni Yerga tortuvchi kuch?', 'Og‘irlik kuchi'], ['Haroratni o‘lchaydigan asbob?', 'Termometr'], ['Quvvatning SI birligi?', 'Vatt'],
		],
		medium: [
			['3 m/s² tezlanish 2 soniya davom etsa, tezlik qancha o‘zgaradi?', '6 m/s'], ['Ketma-ket ulangan qarshiliklar qanday topiladi?', 'Yig‘indisi olinadi'], ['12 V kuchlanish va 4 Ω qarshilikda tok kuchi?', '3 A'], ['Jismga 10 N kuch ta’sir etib, uni 2 m siljitsa bajarilgan ish?', '20 J'], ['Zichlik formulasi?', 'ρ = m / V'], ['Tebranish davri nimani bildiradi?', 'Bir to‘liq tebranish vaqti'], ['Yassi ko‘zguda tasvir qanday bo‘ladi?', 'Mavhum va to‘g‘ri'], ['Suyuqlik bosimi nimaga bog‘liq?', 'Zichlik va chuqurlikka'], ['Parallel ulangan tarmoqlarda kuchlanish qanday?', 'Bir xil'], ['Tovush qaysi muhitda tarqalmaydi?', 'Vakuumda'],
		],
		hard: [
			['4 kg jism 3 m/s² tezlanmoqda. Natijaviy kuch?', '12 N'], ['2 Ω va 3 Ω parallel ulangan. Umumiy qarshilik?', '1,2 Ω'], ['200 N kuch 0,5 m² yuzaga ta’sir etsa bosim?', '400 Pa'], ['54 km/soat tezlik m/s da?', '15 m/s'], ['2 kg suvni 5 °C isitish uchun (c=4200) issiqlik?', '42 000 J'], ['6 Ω qarshilikdan 2 A tok o‘tsa quvvat?', '24 W'], ['Jismning impulsi formulasi?', 'p = mv'], ['Linzaning optik kuchi 2 dptr. Fokus masofasi?', '0,5 m'], ['1 kg jism 20 m balandlikda (g=10) potensial energiyasi?', '200 J'], ['Transformator ishlash prinsipi?', 'Elektromagnit induksiya'],
		],
	},
	'Rus tili va adabiyoti': {
		easy: [
			['“Книга” so‘zining ko‘plik shakli?', 'Книги'], ['“Я читаю” qaysi zamon?', 'Hozirgi zamon'], ['“Большой” so‘zining antonimi?', 'Маленький'], ['“Мама” qaysi rod?', 'Женский род'], ['“Мы” olmoshi qaysi shaxs?', 'Birinchi shaxs ko‘plik'], ['“Дом” so‘zining ko‘pligi?', 'Дома'], ['“Красивый” qanday so‘z turkumi?', 'Sifat'], ['“Идти” qaysi so‘z turkumi?', 'Fe’l'], ['“Спасибо” so‘zining ma’nosi?', 'Rahmat'], ['“Кошка” so‘zining tarjimasi?', 'Mushuk'],
		],
		medium: [
			['To‘g‘ri shaklni toping: “Мы учимся ___ школе.”', 'В школе'], ['“Я прочитал” fe’lining turi?', 'Tugallangan harakat'], ['“Нет ___” birikmasini to‘ldiring: “Нет ___.”', 'Книги'], ['“Вчера” qaysi so‘z turkumi?', 'Ravish'], ['“Интересная книга” birikmasida sifat qaysi rodga moslashgan?', 'Женский род'], ['“Учитель” so‘zining ayol jinsidagi shakli?', 'Учительница'], ['“Писать” fe’lining 1-shaxs birlik shakli?', 'Пишу'], ['“Синий” so‘zining qisqa shakli (erkak rod)?', 'Синь'], ['“Я живу в Ташкенте” gapida joyni bildirgan so‘z?', 'В Ташкенте'], ['“Быстро” so‘zining antonimi?', 'Медленно'],
		],
		hard: [
			['“К которому часу?” savoliga mos kelishik?', 'Дательный падеж'], ['“Прочитав книгу, он ответил” gapidagi ravishdosh?', 'Прочитав'], ['“Пять студентов” birikmasidagi ot shakli?', 'Родительный падеж единственного числа'], ['“Который” so‘zi qanday olmosh?', 'Nisbiy olmosh'], ['“Несмотря на дождь” birikmasidagi предлог?', 'Несмотря на'], ['“Сделанный учеником проект” tarkibidagi sifatdosh?', 'Сделанный'], ['“Если бы я знал...” gapidagi fe’l mayli?', 'Shart mayli'], ['“По окончании урока” birikmasida kelishik?', 'Родительный падеж'], ['“Ни..., ни...” qanday bog‘lovchi?', 'Takroriy inkor bog‘lovchisi'], ['“Лес, который раскинулся у реки” tarkibidagi ergash gap turi?', 'Aniqlovchi ergash gap'],
		],
	},
	IELTS: {
		easy: [
			['Choose the correct form: “She ___ to school every day.”', 'goes'], ['What is the plural of “child”?', 'children'], ['Choose the past form of “go”.', 'went'], ['Choose the opposite of “increase”.', 'decrease'], ['Complete: “There ___ two books on the desk.”', 'are'], ['Choose the correct article: “___ university”.', 'a'], ['What is a synonym for “important”?', 'significant'], ['Choose the correct pronoun: “Ali and ___ went home.”', 'I'], ['Complete: “I have lived here ___ 2020.”', 'since'], ['Choose the comparative form of “good”.', 'better'],
		],
		medium: [
			['Complete: “I ___ English for three years.”', 'have studied'], ['Choose the closest meaning of “significant”.', 'considerable'], ['Choose the correct sentence with “despite”.', 'Despite the rain, we went out.'], ['Complete: “If I ___ more time, I would travel.”', 'had'], ['Choose the correct passive form: “They built the bridge in 2010.”', 'The bridge was built in 2010.'], ['Complete: “She is interested ___ science.”', 'in'], ['Choose the correct reported speech: He said, “I am tired.”', 'He said that he was tired.'], ['Choose the best linker: “___ it was late, they continued.”', 'Although'], ['Complete: “The number of students ___ increasing.”', 'is'], ['Choose the correct form: “This is the ___ book I have read.”', 'most interesting'],
		],
		hard: [
			['Complete: “Had I known, I ___ earlier.”', 'would have called'], ['Choose the correct inversion.', 'Rarely have I seen such dedication.'], ['Complete: “The proposal, ___ was revised twice, was approved.”', 'which'], ['Choose the best meaning of “mitigate”.', 'make less severe'], ['Complete: “Were the data ___, the conclusion would change.”', 'to differ'], ['Choose the correct collocation.', 'pose a threat'], ['Complete: “No sooner ___ than the phone rang.”', 'had I arrived'], ['Choose the correct form: “It is essential that he ___ present.”', 'be'], ['Choose the best paraphrase of “a double-edged sword”.', 'Something with both benefits and drawbacks'], ['Complete: “The evidence is far from ___.”', 'conclusive'],
		],
	},
	'Tarix': {
		easy: [
			['Amir Temur davlatining poytaxti?', 'Samarqand'], ['O‘zbekiston mustaqilligi qachon e’lon qilingan?', '1991-yil 31-avgust'], ['Buyuk Ipak yo‘li qaysi hududlarni bog‘lagan?', 'Sharqiy Osiyo va Yevropani'], ['O‘zbekiston mustaqillik kuni qaysi sana?', '1-sentabr'], ['Qadimgi Misr qaysi daryo bo‘yida rivojlangan?', 'Nil'], ['Jaloliddin Manguberdi kimga qarshi kurashgan?', 'Mo‘g‘ullarga'], ['O‘zbekiston Konstitutsiyasi qabul qilingan sana?', '8-dekabr 1992-yil'], ['Rim imperiyasining mashhur shahri?', 'Rim'], ['Temuriylar davrida ilm-fan rivojlangan shahar?', 'Samarqand'], ['Ikkinchi jahon urushi qaysi yillarda bo‘lgan?', '1939–1945-yillarda'],
		],
		medium: [
			['Amir Temur qachon Movarounnahr hukmdori bo‘lgan?', '1370-yilda'], ['Mirzo Ulug‘bek qaysi sohada mashhur?', 'Astronomiya'], ['“Boburnoma” asarining muallifi?', 'Zahiriddin Muhammad Bobur'], ['Jadidchilik harakatining asosiy maqsadlaridan biri?', 'Ma’rifat va ta’limni isloh qilish'], ['Xiva xonligining poytaxti?', 'Xiva'], ['Buxoro amirligida hukmdor qanday atalgan?', 'Amir'], ['Fransuz inqilobi boshlangan yil?', '1789-yil'], ['AQSh mustaqillik deklaratsiyasi qabul qilingan yil?', '1776-yil'], ['Qadimgi Yunonistonda demokratiya markazi bo‘lgan shahar?', 'Afina'], ['O‘zbekiston BMTga qachon a’zo bo‘lgan?', '1992-yilda'],
		],
		hard: [
			['Amir Temur davlatida “Tuzuklar” asari nimani bayon qiladi?', 'Davlat boshqaruvi va harbiy tartiblarni'], ['Ulug‘bek rasadxonasi qaysi shaharda qurilgan?', 'Samarqandda'], ['Qoraxoniylar davrida yaratilgan “Qutadg‘u bilig” muallifi?', 'Yusuf Xos Hojib'], ['“Devonu lug‘otit turk” asarini kim yozgan?', 'Mahmud Koshg‘ariy'], ['Jadid ma’rifatparvari Abdulla Avloniy maktabi qaysi shaharda faoliyat yuritgan?', 'Toshkentda'], ['Birinchi jahon urushi qaysi yillarda davom etgan?', '1914–1918-yillarda'], ['Vestfaliya tinchligi qaysi yilda tuzilgan?', '1648-yilda'], ['Renessans dastlab qaysi mamlakatda boshlangan?', 'Italiyada'], ['“Temuriylar uyg‘onish davri” asosan qaysi asrlarga to‘g‘ri keladi?', 'XIV–XV asrlarga'], ['O‘zbekiston SSR qachon tashkil topgan?', '1924-yilda'],
		],
	},
	'Biologiya': {
		easy: [
			['Hujayrada energiya ishlab chiqaruvchi organoid?', 'Mitoxondriya'], ['Fotosintez qayerda kechadi?', 'Xloroplastda'], ['Qonda kislorod tashuvchi hujayralar?', 'Eritrotsitlar'], ['Odam nafas olishda qaysi gazni yutadi?', 'Kislorod'], ['O‘simlikning suv shimuvchi qismi?', 'Ildiz'], ['Odam yuragi nechta kameradan iborat?', 'To‘rtta'], ['Irsiy axborotni saqlovchi molekula?', 'DNK'], ['Asalarilar qanday hayvonlar guruhiga kiradi?', 'Hasharotlar'], ['Baliqlar qaysi a’zo bilan nafas oladi?', 'Jabra'], ['Voyaga yetgan odam skeletida taxminan nechta suyak bor?', '206 ta'],
		],
		medium: [
			['Fotosintezda atmosferaga qaysi gaz ajraladi?', 'Kislorod'], ['Qon ivishida asosiy rol o‘ynaydigan hujayra bo‘lagi?', 'Trombotsit'], ['Odamda ovqat hazm bo‘lishi qayerda boshlanadi?', 'Og‘iz bo‘shlig‘ida'], ['Genotip nimani bildiradi?', 'Organizm genlarining majmuasini'], ['O‘simlik hujayrasida turgor bosimini saqlovchi tuzilma?', 'Vakuola'], ['Buyrakning asosiy vazifasi?', 'Qonni filtrlash va siydik hosil qilish'], ['Mitoz natijasida nechta qiz hujayra hosil bo‘ladi?', 'Ikkita'], ['Oziq zanjirida produsentlar kimlar?', 'Yashil o‘simliklar'], ['Odamda insulin gormonini qaysi a’zo ishlab chiqaradi?', 'Oshqozon osti bezi'], ['Ekotizimda parchalovchilar vazifasi?', 'Organik qoldiqlarni parchalash'],
		],
		hard: [
			['Meyozning biologik ahamiyati nimada?', 'Xromosomalar sonini avlodlarda barqaror saqlash'], ['Aa × Aa chatishtirishda aa genotip ehtimoli?', '25%'], ['Mitoxondrial DNK odatda qaysi ota-onadan o‘tadi?', 'Onadan'], ['Fotosintezning yorug‘lik bosqichida asosiy mahsulot?', 'ATP va NADPH'], ['Osmos qanday jarayon?', 'Suvning yarim o‘tkazuvchan membranadan o‘tishi'], ['Antitana ishlab chiqaruvchi limfotsitlar?', 'B-limfotsitlar'], ['Populyatsiya genofondining avlodlar davomida o‘zgarishi?', 'Mikroevolyutsiya'], ['Krebs sikli hujayraning qaysi qismida kechadi?', 'Mitoxondriya matriksida'], ['Transkripsiya jarayonida nima sintezlanadi?', 'RNK'], ['Hardy–Weinberg muvozanatida allel chastotalari yig‘indisi?', 'p + q = 1'],
		],
	},
	'Huquq': {
		easy: [
			['O‘zbekiston Konstitutsiyasi ilk bor qachon qabul qilingan?', '1992-yil 8-dekabr'], ['Fuqarolik muomala layoqati to‘liq odatda necha yoshda?', '18 yoshda'], ['Odil sudlovni kim amalga oshiradi?', 'Sud'], ['O‘zbekistonda davlat hokimiyatining birdan-bir manbai?', 'Xalq'], ['Qonun oldida fuqarolar qanday?', 'Teng'], ['Oliy qonun hujjati?', 'Konstitutsiya'], ['Jinoyat uchun javobgarlikni belgilaydigan huquq sohasi?', 'Jinoyat huquqi'], ['Shartnoma nima?', 'Tomonlarning kelishuvi'], ['Sud qarorini qabul qiluvchi mustaqil organ?', 'Sud'], ['O‘zbekiston Respublikasining davlat tili?', 'O‘zbek tili'],
		],
		medium: [
			['Qonun chiqaruvchi oliy vakillik organi?', 'Oliy Majlis'], ['Ijro etuvchi hokimiyatni amalga oshiruvchi organ?', 'Vazirlar Mahkamasi'], ['Fuqarolik huquqida bitimning asosiy belgisi?', 'Huquqiy oqibat tug‘dirishga qaratilgan iroda'], ['Aybsizlik prezumpsiyasi nimani anglatadi?', 'Aybi sudda isbotlanmaguncha shaxs aybsiz hisoblanadi'], ['Voyaga yetmaganlar mehnatida asosiy kafolat?', 'Qisqartirilgan ish vaqti'], ['Nikoh qaysi organda rasmiylashtiriladi?', 'FHDYO organida'], ['Ma’muriy huquqbuzarlik uchun qo‘llanadigan jazo turi?', 'Jarima'], ['Sud hokimiyatining asosiy vazifasi?', 'Odil sudlovni amalga oshirish'], ['Shaxsning asosiy huquq va erkinliklari qayerda mustahkamlanadi?', 'Konstitutsiyada'], ['Mehnat shartnomasi tomonlari kimlar?', 'Xodim va ish beruvchi'],
		],
		hard: [
			['Normativ-huquqiy hujjatlarning yuridik kuchi nimani belgilaydi?', 'Hujjatlar o‘rtasidagi ustuvorlik tartibini'], ['Konstitutsiyaviy nazoratning maqsadi?', 'Hujjatlarning Konstitutsiyaga muvofiqligini tekshirish'], ['Fuqarolik da’vosida da’vo muddati nimani anglatadi?', 'Huquqni sud orqali himoya qilish uchun belgilangan muddatni'], ['Shartnomani haqiqiy emas deb topish oqibati?', 'Uning yuridik kuchi bo‘lmasligi'], ['Jinoyat tarkibining obyektiv tomoni nimani qamrab oladi?', 'Qilmish, oqibat va sababiy bog‘lanishni'], ['Apellyatsiya shikoyati qaysi qaror yuzasidan beriladi?', 'Qonuniy kuchga kirmagan sud qarori yuzasidan'], ['Mehnat nizosini ko‘ruvchi organlardan biri?', 'Sud'], ['Huquqiy davlatning muhim belgisi?', 'Hokimiyatlar bo‘linishi va qonun ustuvorligi'], ['Xalqaro shartnomaning milliy huquqdagi o‘rni?', 'Qonunda belgilangan tartibda qo‘llanadi'], ['Shaxsiy ma’lumotlarni qayta ishlashning muhim sharti?', 'Qonuniy asos yoki rozilik'],
		],
	},
	'Geografiya': {
		easy: [
			['Dunyodagi eng katta okean?', 'Tinch okeani'], ['Ekvator kengligi?', '0°'], ['O‘zbekistonning yirik daryolaridan biri?', 'Amudaryo'], ['Yerning tabiiy yo‘ldoshi?', 'Oy'], ['Dunyodagi eng katta materik?', 'Yevrosiyo'], ['Xaritada shimol odatda qaysi tomonda?', 'Yuqorida'], ['Eng katta issiq cho‘l?', 'Sahroi Kabir'], ['O‘zbekiston poytaxti?', 'Toshkent'], ['Yer sharining modeli?', 'Globus'], ['Dunyoning eng baland tog‘i?', 'Everest'],
		],
		medium: [
			['Atmosferaning ob-havo hodisalari yuz beradigan quyi qatlami?', 'Troposfera'], ['Daryoning boshlanish joyi nima deyiladi?', 'Manba'], ['Aholi zichligi qanday topiladi?', 'Aholi soni / maydon'], ['Musson shamollari qachon yo‘nalishini o‘zgartiradi?', 'Fasllarga qarab'], ['O‘zbekiston qaysi ikki davlat bilan dengizga chiqish uchun chegaradosh?', 'Hech biri bilan'], ['Yer po‘stining yirik harakatlanuvchi qismlari?', 'Litosfera plitalari'], ['Yog‘in miqdorini o‘lchaydigan asbob?', 'Yomg‘ir o‘lchagich'], ['O‘rta Osiyodagi yirik yopiq suv havzasi?', 'Orol dengizi'], ['Uzunlikning boshlang‘ich meridiani qayerdan o‘tadi?', 'Grinvichdan'], ['Vulkanlar ko‘proq qaysi hududlarda joylashadi?', 'Litosfera plitalari chegaralarida'],
		],
		hard: [
			['Geografik azimut qaysi yo‘nalishdan boshlab o‘lchanadi?', 'Shimoldan soat mili bo‘yicha'], ['Harorat har 100 metrda o‘rtacha qancha pasayadi?', 'Taxminan 0,6 °C'], ['Daryo havzasi nima?', 'Daryoga suv yig‘iladigan hudud'], ['Koriolis kuchi nimaga bog‘liq?', 'Yerning aylanishiga'], ['Urbanizatsiya darajasi nimani ko‘rsatadi?', 'Shahar aholisining umumiy aholidagi ulushini'], ['Izobar xaritada nimani birlashtiradi?', 'Bir xil atmosfera bosimli nuqtalarni'], ['Subduktsiya jarayoni nima?', 'Bir litosfera plitasining ikkinchisi ostiga kirishi'], ['Tabiiy ko‘payish qanday topiladi?', 'Tug‘ilishdan o‘limni ayirish orqali'], ['Okean sho‘rligi odatda qaysi birlikda o‘lchanadi?', 'Promille'], ['Siklon markazida atmosfera bosimi qanday bo‘ladi?', 'Past'],
		],
	},
	'Matematika': {
		easy: [
			['200 ning 15 foizi?', '30'], ['x + 7 = 19 bo‘lsa x?', '12'], ['Uchburchak burchaklari yig‘indisi?', '180°'], ['12 × 8?', '96'], ['144 ning kvadrat ildizi?', '12'], ['1/2 + 1/4?', '3/4'], ['3 ning kvadrati?', '9'], ['1 kilometr necha metr?', '1000'], ['80 ning 25 foizi?', '20'], ['Teng tomonli uchburchakning har bir burchagi?', '60°'],
		],
		medium: [
			['2x − 5 = 13 tenglamada x?', '9'], ['Tomonlari 5 va 8 bo‘lgan to‘g‘ri to‘rtburchak yuzi?', '40'], ['3, 7, 8, 12 sonlarining arifmetik o‘rtachasi?', '7,5'], ['2³ × 2²?', '32'], ['200 000 so‘mga 10% chegirma berildi. Yangi narx?', '180 000 so‘m'], ['Radiusi 4 bo‘lgan aylana uzunligi?', '8π'], ['|−9| qiymati?', '9'], ['5 ta ketma-ket sonning o‘rtachasi 12. O‘rtadagi son?', '12'], ['x/3 = 7 tenglamada x?', '21'], ['Katetlari 6 va 8 bo‘lgan to‘g‘ri burchakli uchburchak gipotenuzasi?', '10'],
		],
		hard: [
			['x² − 5x + 6 = 0 tenglamaning ildizlari?', '2 va 3'], ['log₂ 32 qiymati?', '5'], ['Agar sin α = 3/5 va α o‘tkir bo‘lsa, cos α?', '4/5'], ['Arifmetik progressiyada a₁=4, d=3. a₁₀?', '31'], ['(x²−9)/(x−3), x≠3 ifodani soddalashtiring.', 'x + 3'], ['Radiusi 3 bo‘lgan shar hajmi?', '36π'], ['5 ta elementdan 2 tasini tanlash usullari soni?', '10'], ['2ˣ = 16 tenglamada x?', '4'], ['y = x² − 4x + 1 parabola uchining x koordinatasi?', '2'], ['Geometrik progressiyada b₁=3, q=2. Dastlabki 5 had yig‘indisi?', '93'],
		],
	},
	'Kimyo': {
		easy: [
			['Suv molekulasining formulasi?', 'H₂O'], ['Neytral muhit pH qiymati?', '7'], ['Natriyning kimyoviy belgisi?', 'Na'], ['Kislorodning kimyoviy belgisi?', 'O'], ['Osh tuzining formulasi?', 'NaCl'], ['Atom yadrosida qaysi zarrachalar bor?', 'Proton va neytron'], ['Karbonat angidrid formulasi?', 'CO₂'], ['Temirning kimyoviy belgisi?', 'Fe'], ['Kislota lakmusni qanday rangga o‘zgartiradi?', 'Qizil'], ['Moddaning eng kichik kimyoviy xossali zarrachasi?', 'Molekula'],
		],
		medium: [
			['2H₂ + O₂ → 2H₂O tenglamasida H₂ koeffitsiyenti?', '2'], ['H₂SO₄ moddasining nomi?', 'Sulfat kislota'], ['Atom raqami nimaga teng?', 'Protonlar soniga'], ['CaCO₃ qizdirilganda hosil bo‘ladigan gaz?', 'CO₂'], ['NaOH qanday modda?', 'Ishqor'], ['1 mol modda tarkibidagi zarrachalar soni?', '6,02 × 10²³'], ['Metall bog‘lanish qaysi zarrachalar orasida?', 'Metall atomlari va erkin elektronlar'], ['Oksidlanish jarayonida zarracha nima yo‘qotadi?', 'Elektron'], ['HCl suvda eriganda qanday ion hosil qiladi?', 'H⁺'], ['Davriy jadvaldagi bir guruh elementlari nimasi bilan o‘xshash?', 'Tashqi elektronlar soni'],
		],
		hard: [
			['0,5 mol NaCl massasi (M=58,5 g/mol)?', '29,25 g'], ['0,2 mol/ L eritmaning 500 ml ida modda miqdori?', '0,1 mol'], ['2Al + 3Cl₂ → 2AlCl₃ tenglamasida Cl₂ koeffitsiyenti?', '3'], ['CH₄ molekulasida uglerodning oksidlanish darajasi?', '−4'], ['Ekzotermik reaksiya nima qiladi?', 'Issiqlik ajratadi'], ['pH=3 bo‘lgan eritma pH=5 eritmadan necha marta kislotaliroq?', '100 marta'], ['1s² 2s² 2p⁶ 3s¹ konfiguratsiya qaysi elementniki?', 'Natriy'], ['Esterifikatsiya natijasida odatda nima hosil bo‘ladi?', 'Murakkab efir va suv'], ['0,25 mol gaz normal sharoitda qancha hajm egallaydi?', '5,6 L'], ['Le-Shatele prinsipiga ko‘ra bosim oshsa gazli muvozanat qaysi tomonga siljiydi?', 'Gaz molekulalari kam tomonga'],
		],
	},
	'Ingliz tili': {
		easy: [
			['Choose: “She ___ to school every day.”', 'goes'], ['Plural of “child”?', 'children'], ['Past form of “go”?', 'went'], ['Opposite of “hot”?', 'cold'], ['Complete: “They ___ my friends.”', 'are'], ['Choose the article: “___ apple”.', 'an'], ['Past form of “see”?', 'saw'], ['Translate “kitob” into English.', 'book'], ['Choose: “I ___ a student.”', 'am'], ['Plural of “box”?', 'boxes'],
		],
		medium: [
			['Complete: “I ___ English since 2022.”', 'have studied'], ['Choose: “If it rains, we ___ at home.”', 'will stay'], ['Passive: “They clean the room every day.”', 'The room is cleaned every day.'], ['Choose the correct preposition: “good ___ maths”.', 'at'], ['Reported speech: She said, “I am busy.”', 'She said that she was busy.'], ['Comparative form of “far”?', 'farther'], ['Complete: “Neither Ali nor his friends ___ here.”', 'are'], ['Choose: “I look forward to ___ you.”', 'meeting'], ['Complete: “By the time we arrived, the film ___.”', 'had started'], ['Meaning of “borrow”?', 'To take something and return it later'],
		],
		hard: [
			['Complete: “Had I known, I ___ earlier.”', 'would have called'], ['Choose the correct inversion.', 'Rarely have I seen such dedication.'], ['Complete: “The proposal, ___ was revised twice, was approved.”', 'which'], ['Meaning of “mitigate”?', 'make less severe'], ['Complete: “Were the data ___, the conclusion would change.”', 'to differ'], ['Choose the correct collocation.', 'pose a threat'], ['Complete: “No sooner ___ than the phone rang.”', 'had I arrived'], ['Complete: “It is essential that he ___ present.”', 'be'], ['Meaning of “a double-edged sword”?', 'Something with both benefits and drawbacks'], ['Complete: “The evidence is far from ___.”', 'conclusive'],
		],
	},
	'Turk tili': {
		easy: [
			['“Su” so‘zining ma’nosi?', 'Suv'], ['“Merhaba” so‘zining tarjimasi?', 'Salom'], ['“Ev” so‘zining tarjimasi?', 'Uy'], ['“Kitap” so‘zining tarjimasi?', 'Kitob'], ['“Ben” olmoshi kimni bildiradi?', 'Men'], ['“Güzel” so‘zining ma’nosi?', 'Chiroyli'], ['“Anne” so‘zining tarjimasi?', 'Ona'], ['“Bir” soni nechani bildiradi?', '1'], ['“Evet” so‘zining ma’nosi?', 'Ha'], ['“Hayır” so‘zining ma’nosi?', 'Yo‘q'],
		],
		medium: [
			['“Ben okula gidiyorum” gapining tarjimasi?', 'Men maktabga borayapman.'], ['“Evler” so‘zining ma’nosi?', 'Uylar'], ['“Dün” so‘zining ma’nosi?', 'Kecha'], ['“Yarın” so‘zining ma’nosi?', 'Ertaga'], ['“Benim kitabım” nimani anglatadi?', 'Mening kitobim'], ['“Çocuklar parkta oynuyor” gapida fe’l?', 'Oynuyor'], ['“Büyük” so‘zining antonimi?', 'Küçük'], ['“Biz Türkçe öğreniyoruz” gapidagi zamon?', 'Hozirgi davom zamon'], ['“Masada” so‘zidagi -da qo‘shimchasi?', 'O‘rin-payt qo‘shimchasi'], ['“Geldim” fe’lining shaxsi?', 'Birinchi shaxs birlik'],
		],
		hard: [
			['“Yapabilseydim” fe’lining ma’nosi?', 'Qila olganimda edi'], ['“Kitaplarınızdan” so‘zida nechta qo‘shimcha bor?', 'Uchta'], ['“Gelse de” birikmasi qanday ma’no beradi?', 'Shartga zidlik'], ['“Onun gelmesini bekliyorum” gapidagi “gelmesini” vazifasi?', 'To‘ldiruvchi vazifasidagi masdar'], ['“Çalışırken müzik dinler” gapidagi -ken qo‘shimchasi?', 'Payt ravishdoshi'], ['“Bu ev satılmıştır” gapining nisbat shakli?', 'Majhul nisbat'], ['“Ne kadar çalışırsan o kadar başarırsın” ma’nosi?', 'Qancha ishlasang, shuncha muvaffaqiyat qozonasan'], ['“Görüşmek üzere” iborasining ma’nosi?', 'Ko‘rishguncha'], ['“Bana göre” iborasi nimani anglatadi?', 'Mening fikrimcha'], ['“Yapmış olmalı” birikmasining ma’nosi?', 'Qilgan bo‘lsa kerak'],
		],
	},
}

function hashSeed(seed: string): number {
	let hash = 2166136261
	for (let index = 0; index < seed.length; index += 1) {
		hash ^= seed.charCodeAt(index)
		hash = Math.imul(hash, 16777619)
	}
	return hash >>> 0
}

function buildRandom(seed: string): () => number {
	let state = hashSeed(seed)
	return () => {
		state = (state + 0x6d2b79f5) >>> 0
		let value = Math.imul(state ^ (state >>> 15), 1 | state)
		value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296
	}
}

export type ExamScore = {
	score: number
	total: number
	reachedLevel: number
}

export function scoreExamAnswers(questions: ExamQuestion[], answers: number[]): ExamScore {
	let score = 0
	const wrongByLevel = [0, 0, 0]
	questions.forEach((question, index) => {
		if (answers[index] === question.answerIndex) {
			score += 1
		} else {
			wrongByLevel[Math.min(2, Math.floor(index / 10))] += 1
		}
	})
	const reachedLevel = wrongByLevel[0] <= 2 ? (wrongByLevel[1] <= 2 ? 3 : 2) : 1
	return { score, total: questions.length, reachedLevel }
}

export function buildExamQuestions(subject: string, seed: string): ExamQuestion[] {
	const set = SUBJECT_QUESTIONS[subject]
	if (!set) return []
	const random = buildRandom(`${subject}:${seed}`)
	return [...set.easy, ...set.medium, ...set.hard].map(([prompt, answer], questionIndex, all) => {
		const candidates = all.map(([, candidate]) => candidate).filter(candidate => candidate !== answer)
		const distractors: string[] = []
		for (let offset = 0; distractors.length < 3 && offset < candidates.length * 2; offset += 1) {
			const candidate = candidates[(questionIndex * 7 + offset * 3) % candidates.length]
			if (!distractors.includes(candidate)) distractors.push(candidate)
		}
		const choices = [answer, ...distractors]
		for (let index = choices.length - 1; index > 0; index -= 1) {
			const swapIndex = Math.floor(random() * (index + 1))
			;[choices[index], choices[swapIndex]] = [choices[swapIndex], choices[index]]
		}
		return { id: questionIndex, prompt, choices, answerIndex: choices.indexOf(answer) }
	})
}
