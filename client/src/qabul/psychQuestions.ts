export type PsychQuestion = { id: string; prompt: string; options: string[] }

/** Daraja testidan keyingi qisqa so'rovnoma: o'qish sifatiga ta'sir qiladigan tashqi omillar. Natija faqat saqlanadi. */
export const PSYCH_QUESTIONS: PsychQuestion[] = [
	{
		id: 'home-space',
		prompt: 'Uyda dars qilish uchun tinch joyingiz bormi?',
		options: ['Ha, alohida xona yoki burchagim bor', 'Umumiy xonada, ba‘zan shovqin bo‘ladi', 'Yo‘q, dars qilishga joy topish qiyin'],
	},
	{
		id: 'family-support',
		prompt: 'Uyingizdagilar o‘qishingizga qanchalik e‘tibor beradi?',
		options: ['Doim qiziqishadi va yordam berishadi', 'Ba‘zan so‘rab turishadi', 'Deyarli e‘tibor berishmaydi'],
	},
	{
		id: 'money',
		prompt: 'Uyingizdagilar sizga o‘qish uchun qancha pul ajrata oladi?',
		options: ['Kerakli xarajatning hammasini qoplashadi', 'Asosiy qismini qoplashadi', 'Oz qismini qoplashadi', 'O‘qish xarajatini o‘zim topaman'],
	},
	{
		id: 'study-hours',
		prompt: 'Kuniga uy vazifasi va takrorlashga necha soat ajrata olasiz?',
		options: ['1 soatdan kam', '1–2 soat', '2–3 soat', '3 soatdan ko‘p'],
	},
	{
		id: 'duties',
		prompt: 'Uy ishlari yoki ish bilan qancha band bo‘lasiz?',
		options: ['Deyarli band emasman', 'Kuniga 1–2 soat', 'Kuniga 3 soatdan ko‘p'],
	},
	{
		id: 'device',
		prompt: 'Uyda internet va telefon/kompyuter bormi?',
		options: ['Ha, doimiy internet va qurilma bor', 'Faqat telefon bor, internet ba‘zan uzilib turadi', 'Internet yo‘q yoki juda zaif'],
	},
	{
		id: 'distraction',
		prompt: 'O‘qishdan sizni eng ko‘p nima chalg‘itadi?',
		options: ['Telefon va o‘yinlar', 'Do‘stlar bilan vaqt o‘tkazish', 'Oiladagi ishlar', 'Hech narsa chalg‘itmaydi'],
	},
	{
		id: 'commute',
		prompt: 'Darsga kelish sizga qanchalik oson?',
		options: ['Yaqin, piyoda kelaman', 'Transportda 30 daqiqagacha', 'Uzoq, 30 daqiqadan ko‘p yo‘l'],
	},
]
