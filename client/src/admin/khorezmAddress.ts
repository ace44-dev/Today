/**
 * Xorazm viloyati: tuman/shaharlar va ularning mahallalari (MFY).
 * Manba: rasmiy "Xorazm manzillar" ro'yxati (Xorazm_manzillar.pdf, mahalla kodlari bilan).
 * Ro'yxatda bo'lmagan mahalla "Boshqa" orqali qo'lda yoziladi.
 */
export const KHOREZM_DISTRICTS = [
	'Urganch shahri', 'Xiva shahri', 'Bog‘ot tumani', 'Gurlan tumani', 'Qo‘shko‘pir tumani',
	'Urganch tumani', 'Xazorasp tumani', 'Tuproqqal’a tumani', 'Xonqa tumani', 'Xiva tumani',
	'Shovot tumani', 'Yangiariq tumani', 'Yangibozor tumani',
]

export const MAHALLAS_BY_DISTRICT: Record<string, string[]> = {
	'Bog‘ot tumani': [
		'Abu Rayxon Beruniy', 'Ashxabod', 'Bog‘iston', 'Bog‘zor', 'Bo‘ka', 'Dehqonobod', 'G‘alaba', 'Gulshan', 'Gulzor', 'Hunarmand', 'Hurriyat', 'Ko‘na Birlashuv', 'Madaniyat', 'Ma’naviyat', 'Mehnatguli', 'Namuna', 'Navbahor', 'Navro‘z', 'Nayman', 'Nurafshon', 'Nurli Hayot', 'Nurli Maskan', 'Obod', 'Oltinqum', 'Oq Oltin', 'Oqtepa', 'Ortiq Otajonov', 'O‘zbekiston', 'O‘zgarish', 'Paxtaobod', 'Qalajiqqal’a', 'Qipchoq', 'Qorabog‘', 'Qulonqorabog‘', 'Sahovat', 'Sohibkor', 'To‘pchi', 'Tozabozor', 'Ustalar', 'Uzumzor', 'Yangi Qadam', 'Yosh O‘smir', 'Yuksalish',
	],
	'Gurlan tumani': [
		'Baynalmilal', 'Besh Uy', 'Birlashgan', 'Bog‘ishamol', 'Bog‘iston', 'Boldoqli', 'Bo‘zqal’a', 'Chakkalar', 'Chinobod', 'Dehqon', 'Dehqonobod', 'Do‘simbiy', 'Do‘stlik', 'Do‘stlik Bog‘i', 'Esabiy', 'Eshimjiron', 'Fidokor', 'Gulshan', 'Ishonch', 'Jaloyir', 'Madadkor', 'Marbugat', 'Marifat', 'Mevazor', 'Moyli', 'Navbahor', 'Navbir-Yop', 'Navro‘z', 'Nukus', 'Nurafshon', 'Nurli Yo‘l', 'Nurobod', 'Obod', 'Olchin', 'Olg‘a', 'Oqqum', 'O‘yilma', 'Paxtachi', 'Qangli', 'Qatariq', 'Saxtiyon', 'Shang‘i', 'Shodlik', 'Sovunchi', 'Taxtako‘pir', 'Vatanparvar', 'Yangi Asr', 'Yangi Bog‘', 'Yormish', 'Ziyokor',
	],
	'Qo‘shko‘pir tumani': [
		'Adolat', 'Amirqum', 'Arablar', 'Ayronko‘l', 'Baratlar', 'Baxoriston', 'Bekobod', 'Bog‘zor', 'Burloq', 'Chamanzor', 'Do‘stlik', 'Dovud', 'Durdona', 'G‘alaba', 'Gulzor', 'Iftixor', 'Ilgaldi', 'Iqbol', 'Ittifoq', 'Kenagas', 'Ko‘ktom', 'Ko‘nazey', 'Madaniyat', 'Mehnatobod', 'Mesit', 'Nezaxas', 'Oltin Voha', 'O‘rta Qishloq', 'O‘rtayop', 'Oshok Ka’la', 'O‘zbekiston', 'Paxtakor', 'Polvon', 'Qadriyat', 'Qoramon', 'Qorovul', 'Sherobod', 'Shixmashhad', 'Shixobod', 'Tagalak', 'Taraqqiyot', 'Uyg‘ur', 'Vaximchi', 'Xayrobod', 'Xonobod', 'Xosiyon', 'Yangilik', 'Yoshlik', 'Yovg‘ir', 'Zarbdor',
	],
	'Urganch tumani': [
		'Adolat', 'Anjirchilar', 'Arablar', 'Arboblar', 'Baxshilar', 'Beruniy', 'Beshayvon', 'Bobodehqon', 'Bog‘dorchi', 'Boqaylar', 'Bo‘ston', 'Chakka Ko‘li', 'Chandir', 'Cho‘lobod', 'G‘alaba', 'Gulobod', 'Hamid Olimjon', 'Jayxun', 'Kattabog‘', 'Killavut', 'Komiljon Otaniyazov', 'Ko‘xna Ovul', 'Mergan Ovul', 'Mevazor', 'Miroblar', 'Munis Xorazmiy', 'Obod', 'Ok Ariklar', 'Oltin Kul', 'Oq Maktab', 'Oq Oltin', 'Oq Yop', 'O‘rtado‘rman', 'Orzu', 'Oyok Bog‘', 'Qaychili', 'Qipchoq', 'Qiyot', 'Qo‘ng‘irot', 'Qoramon', 'Qumravot', 'Rovot', 'Shermatlar', 'Shodlik', 'Sholikorlar', 'Shoxidonlar', 'Tadqiqotchilar', 'Tandirchi', 'Turkmanlar', 'Uchko‘prik', 'Uyshun', 'Xidoyat', 'Xilol', 'Xojiboylar', 'Yangi O‘rtabog‘', 'Yangiobod', 'Yoshlik', 'Yuqorijirmiz', 'Yuqoriovul', 'Zargarlar',
	],
	'Xazorasp tumani': [
		'Al-Xorazmiy', 'Aloqali Ko‘l', 'Amudaryo', 'Barkamol Avlod', 'Beshta', 'Bog‘dor', 'Bogi Eram', 'Bog‘irog‘lar', 'Bo‘ston', 'Buyuk Ajdodlar', 'Buyuk Simo', 'G‘.g‘ulom', 'Gulzor', 'Ishchilar', 'Istiqlol', 'Jaloladdin Manguberdi', 'Juvarxos', 'Kamolot', 'Karvak', 'Kirtepa', 'Ming Otliqlar', 'Munis Xorazmiy', 'Mustaqillik', 'Muxomon', 'Navro‘z', 'Obod Zamin', 'Oq Maydon', 'Otaliq', 'Ovshar', 'Oybek Nomli', 'Paxlavon Maxmud', 'Pichoqchi', 'Qovunchi', 'Sanoat', 'Shirin Quduq', 'Shoduxurram', 'Shovot', 'Shukrona', 'Sulaymon Qal’asi', 'Taraqqiyot', 'Temirchi Maskani', 'Yangi Xayot', 'Yangibozor', 'Yangiobod', 'Yuqori Shovot', 'Zehnli', 'Ziyolilar',
	],
	'Xonqa tumani': [
		'Ahillik', 'Barkamollik', 'Bunyodkor', 'Do‘rmon', 'Do‘stlik', 'Durgadik', 'Ehtirom', 'Ezgulik', 'Fidoyilar', 'G‘ayrat', 'Gulg‘uncha', 'Guliston', 'Ilg‘or', 'Istiqlol', 'Jannatmakon', 'Katta Kuch', 'Madaniy Yer', 'Madaniyat', 'Mahorat', 'Mangulik', 'Moshto‘g‘ay', 'Muqaddas', 'Mustaqillik', 'Navro‘z', 'Nurafshon', 'Nurobod', 'Obod', 'Olchin', 'Oydin Hayot', 'Pahlavonlar', 'Paxtagul', 'Paxtakor', 'Porlok', 'Qoramozi', 'Shirin', 'Shodlik', 'Tayanch', 'Toma', 'Turkiston', 'Vatanparvar', 'Yangi Turmush', 'Yangilanish', 'Yosh Kuch', 'Znaxos',
	],
	'Xiva tumani': [
		'Al Xorazmiy', 'Arvik', 'Atajon To‘ra', 'Avaz Dunak', 'Bo‘ston', 'Chanashik', 'Chinobod', 'Dashyoq', 'Gandimyon', 'Go‘ja Guzari', 'G‘ovuk', 'Gulshan', 'Istiqlol', 'Juryon', 'Kattibosh', 'Kushchi Kattabog‘', 'Oq Yop', 'Pana Maxsim', 'Parchanxos', 'Parisha', 'Pirnaxos', 'Pishkanik', 'Polosulton', 'Qora Qum', 'Qumyop', 'Sapcha', 'Serchalli', 'Shayx Najmiddin Kubro', 'Shomoxulum', 'Sho‘r Ko‘l', 'Soyot', 'Varangzon', 'Xazrati Xayit Eshon', 'Xorvuz',
	],
	'Shovot tumani': [
		'Arbek', 'Arbob', 'Archazor', 'Asavey', 'Beshchiqir', 'Beshmargan', 'Bog‘bon', 'Bo‘ston', 'Botirlar', 'Bunyodkor', 'Buyrachi', 'Chig‘atoy', 'Do‘stlik', 'Eshon-Qal’a', 'Guliston', 'Gulshan', 'Idaliqal’a', 'Ijtimoiyat', 'Ipakchi', 'Istiqbol', 'Katkal’a', 'Komiljon Ota', 'Komiljon Otaniyozov', 'Madaniyat', 'Maxtumquli', 'Mevazor', 'Monoq', 'Navro‘z', 'Ogaxiy', 'Oltinqal’a', 'Oq-Ko‘l (mahtumquli)', 'Oq-Oltin', 'Paxtakor', 'Po‘lat', 'Qangli', 'Qirg‘oq Bo‘yi', 'Qiyot', 'Qo‘shko‘pir', 'Qum-Yop', 'Qunduz', 'Royat', 'Shovot', 'Taraqqiyot', 'To‘qmang‘it', 'Tuproqqal’a', 'Turkiston', 'Uzunko‘l', 'Xitoy', 'Xunarmand', 'Yangi Burloq', 'Yangi O‘zbekiston', 'Yangi Turmush', 'Yangiobod', 'Yangiyo‘l', 'Zamondosh',
	],
	'Yangiariq tumani': [
		'Achchikkuyi', 'Angiariq', 'Arboblar', 'Boyot', 'Chakir', 'Chiqirchi', 'Do‘stlik', 'Egrisolma', 'Gulbog‘', 'Gulshanda', 'Jaloil', 'Karmish', 'Kattabog‘', 'Killovit', 'Ogoxiy', 'Oqmachit', 'Ostona', 'Po‘rsang', 'Qo‘ng‘irot', 'Qorako‘z', 'Qo‘riqtom', 'Qo‘shloq', 'Sardorlar', 'Savgan', 'Sherobod', 'Shirsholi', 'Shixbog‘i', 'Soburzon', 'Tagan', 'Turkiston', 'Tuzloq', 'Ulug‘bek', 'Urganch', 'Uyg‘ur', 'Vakillar', 'Xo‘jalar', 'Yangiariq', 'Yangiobod', 'Yangiyer',
	],
	'Yangibozor tumani': [
		'Barxayot', 'Bog‘olon', 'Bo‘ston', 'Cho‘bolonchi', 'Do‘stlik', 'Guliston', 'Hamdo‘stlik', 'Iftixor', 'Istiqlol', 'Jayxun', 'Katli', 'Mang‘itlar', 'Ming Bog‘olon', 'Navbaxor', 'Navro‘z', 'Ocha-Qala', 'Oltinko‘l', 'Pahlavon Mahmud', 'Qadriyat', 'Qiyot', 'Qora-Tepa', 'Shirinlar', 'Shoirlar', 'Tozado‘rman', 'Xalqobod', 'Xamid Olimjon', 'Xayvat', 'Yangi Obod', 'Yangi Yop', 'Yuqori Boshqir',
	],
	'Tuproqqal’a tumani': [
		'Hazorasp', 'Muhabbat', 'Navbahor', 'Nukus Maskani', 'Nurobod', 'Obod', 'Pastom', 'Saidlar', 'Sarimoy', 'Saxovat', 'Sayapir', 'Sharlauk', 'Shexlar', 'Tuproqqal’a Maskani', 'Yakka Chiqir', 'Yangi Zamin', 'Yo‘ldosh Ohunboboyev', 'Yoshlik',
	],
	'Urganch shahri': [
		'Al-Xorazmiy', 'Ashhabad', 'Avesto', 'Baynalminalchi', 'Besh Mergan', 'Binokor', 'Bobur', 'Bo‘ston', 'Do‘stlik', 'Feruz', 'Gulchilar', 'Gulshan', 'Gulzor', 'Islomobod', 'Istiqlol', 'J.manguberdi', 'Jambul', 'Jingovuz', 'Kamolot', 'Ko‘hna Qal’a', 'Ma’rifat', 'Mash’al', 'Mustaqillik', 'Navbahor', 'Navruz', 'Nurli Xayot', 'Obi Hayot', 'Olimpiya', 'Olma Bog‘', 'Saxovat', 'Shodlik', 'Temir Yo‘lchi', 'Toza Bog‘', 'Umid', 'Xamjihatlik', 'Yangi Hayot', 'Yangi Obod', 'Yangi O‘zbekiston', 'Yuqori Bog‘', 'Ziyokorlar',
	],
	'Xiva shahri': [
		'Angarik', 'Do‘stlik', 'Gazchi', 'Gilamchi', 'Gulirayxon', 'Guliston', 'Gulshan-2', 'Ichon Qa’la', 'Kalta Minor', 'Kaptarxona', 'Lolazor', 'Mevastan', 'Qibla Tozabog‘', 'Qiyot', 'Qumyaska', 'Sangar', 'Shixlar', 'Tozabog‘', 'Yangi Binokor', 'Yangi Hayot', 'Yangi Turmush',
	],
}

/** Tuman uchun tayyor mahalla ro'yxati (yo'q bo'lsa — bo'sh: qo'lda yoziladi). */
export const mahallasOf = (district: string): string[] => MAHALLAS_BY_DISTRICT[district] ?? []
