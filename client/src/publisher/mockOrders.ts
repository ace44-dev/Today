import type { Order } from './types'

/**
 * Vaqtinchalik mock ma'lumot. API ulanganda `MOCK_ORDERS` o'rniga
 * `GET /publisher/orders` javobi ishlatiladi — komponentlar o'zgarmaydi.
 */
export const MOCK_NOW = new Date('2026-12-01T10:30:00')

export const MOCK_ORDERS: Order[] = [
	{
		number: 'ORD-2026-0142',
		studentName: 'Dilnoza Rahimova',
		phone: '+998 90 124 63 18',
		branch: 'Roziy',
		createdAt: '2026-12-01T09:12:00',
		status: 'new',
		lines: [
			{
				bookId: 'math-7',
				title: 'Matematika 7-sinf',
				unitPrice: 68000,
				quantity: 2,
			},
			{
				bookId: 'uzbek-5',
				title: 'Ona tili 5-sinf',
				unitPrice: 54000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0141',
		studentName: 'Sardor Qodirov',
		phone: '+998 93 715 22 40',
		branch: 'Yunusobod',
		createdAt: '2026-12-01T08:47:00',
		status: 'new',
		lines: [
			{
				bookId: 'ielts',
				title: 'IELTS Practice Tests',
				unitPrice: 145000,
				quantity: 1,
			},
		],
		note: 'Muqova yumshoq bo‘lsin.',
	},
	{
		number: 'ORD-2026-0140',
		studentName: 'Malika Tosheva',
		phone: '+998 97 308 91 55',
		branch: 'Chilonzor',
		createdAt: '2026-11-30T17:20:00',
		status: 'new',
		lines: [
			{
				bookId: 'english-file',
				title: 'English File Elementary',
				unitPrice: 120000,
				quantity: 1,
			},
			{
				bookId: 'bio-atlas',
				title: 'Biologiya atlas',
				unitPrice: 98000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0139',
		studentName: 'Javohir Ergashev',
		phone: '+998 90 647 13 02',
		branch: 'Roziy',
		createdAt: '2026-11-30T15:02:00',
		status: 'new',
		lines: [
			{
				bookId: 'chem-8',
				title: 'Kimyo 8-sinf',
				unitPrice: 72000,
				quantity: 3,
			},
		],
	},
	{
		number: 'ORD-2026-0138',
		studentName: 'Nilufar Yo‘ldosheva',
		phone: '+998 88 902 34 71',
		branch: 'Sergeli',
		createdAt: '2026-11-30T11:35:00',
		status: 'new',
		lines: [
			{
				bookId: 'phys-9',
				title: 'Fizika 9-sinf',
				unitPrice: 65000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0137',
		studentName: 'Bekzod Ismoilov',
		phone: '+998 91 230 56 08',
		branch: 'Chilonzor',
		createdAt: '2026-11-29T16:40:00',
		status: 'preparing',
		lines: [
			{
				bookId: 'math-7',
				title: 'Matematika 7-sinf',
				unitPrice: 68000,
				quantity: 4,
			},
		],
	},
	{
		number: 'ORD-2026-0136',
		studentName: 'Zuhra Abdullayeva',
		phone: '+998 94 118 77 29',
		branch: 'Roziy',
		createdAt: '2026-11-29T10:15:00',
		status: 'preparing',
		lines: [
			{
				bookId: 'rus-6',
				title: 'Rus tili 6-sinf',
				unitPrice: 58000,
				quantity: 2,
			},
			{
				bookId: 'uzbek-5',
				title: 'Ona tili 5-sinf',
				unitPrice: 54000,
				quantity: 2,
			},
		],
		note: 'Filialga ertalab yetkazilsin.',
	},
	{
		number: 'ORD-2026-0135',
		studentName: 'Islom Abdullayev',
		phone: '+998 93 401 62 84',
		branch: 'Yunusobod',
		createdAt: '2026-11-28T18:05:00',
		status: 'preparing',
		lines: [
			{
				bookId: 'ielts',
				title: 'IELTS Practice Tests',
				unitPrice: 145000,
				quantity: 2,
			},
		],
	},
	{
		number: 'ORD-2026-0134',
		studentName: 'Feruza Nazarova',
		phone: '+998 90 355 08 46',
		branch: 'Chilonzor',
		createdAt: '2026-11-28T14:30:00',
		status: 'ready',
		lines: [
			{
				bookId: 'english-file',
				title: 'English File Elementary',
				unitPrice: 120000,
				quantity: 3,
			},
		],
	},
	{
		number: 'ORD-2026-0133',
		studentName: 'Otabek Yusupov',
		phone: '+998 99 812 47 03',
		branch: 'Roziy',
		createdAt: '2026-11-27T12:50:00',
		status: 'ready',
		lines: [
			{
				bookId: 'bio-atlas',
				title: 'Biologiya atlas',
				unitPrice: 98000,
				quantity: 1,
			},
			{
				bookId: 'chem-8',
				title: 'Kimyo 8-sinf',
				unitPrice: 72000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0132',
		studentName: 'Sevinch Qobilova',
		phone: '+998 87 664 19 37',
		branch: 'Sergeli',
		createdAt: '2026-11-27T09:25:00',
		status: 'ready',
		lines: [
			{
				bookId: 'math-7',
				title: 'Matematika 7-sinf',
				unitPrice: 68000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0131',
		studentName: 'Doniyor Salimov',
		phone: '+998 91 578 30 12',
		branch: 'Yunusobod',
		createdAt: '2026-11-26T17:10:00',
		status: 'delivering',
		lines: [
			{
				bookId: 'phys-9',
				title: 'Fizika 9-sinf',
				unitPrice: 65000,
				quantity: 2,
			},
		],
	},
	{
		number: 'ORD-2026-0130',
		studentName: 'Madina Sharipova',
		phone: '+998 90 233 74 65',
		branch: 'Chilonzor',
		createdAt: '2026-11-26T13:45:00',
		status: 'delivering',
		lines: [
			{
				bookId: 'ielts',
				title: 'IELTS Practice Tests',
				unitPrice: 145000,
				quantity: 1,
			},
			{
				bookId: 'english-file',
				title: 'English File Elementary',
				unitPrice: 120000,
				quantity: 1,
			},
		],
	},
	{
		number: 'ORD-2026-0129',
		studentName: 'Aziz Tursunov',
		phone: '+998 94 720 15 89',
		branch: 'Roziy',
		createdAt: '2026-11-26T10:20:00',
		status: 'delivered',
		lines: [
			{
				bookId: 'uzbek-5',
				title: 'Ona tili 5-sinf',
				unitPrice: 54000,
				quantity: 3,
			},
		],
	},
	{
		number: 'ORD-2026-0128',
		studentName: 'Gulnoza Mirzayeva',
		phone: '+998 93 305 28 41',
		branch: 'Sergeli',
		createdAt: '2026-11-25T16:00:00',
		status: 'delivered',
		lines: [
			{
				bookId: 'chem-8',
				title: 'Kimyo 8-sinf',
				unitPrice: 72000,
				quantity: 2,
			},
		],
	},
	{
		number: 'ORD-2026-0127',
		studentName: 'Shohruh Xolmatov',
		phone: '+998 88 141 93 20',
		branch: 'Yunusobod',
		createdAt: '2026-11-25T11:30:00',
		status: 'delivered',
		lines: [
			{
				bookId: 'rus-6',
				title: 'Rus tili 6-sinf',
				unitPrice: 58000,
				quantity: 1,
			},
			{
				bookId: 'math-7',
				title: 'Matematika 7-sinf',
				unitPrice: 68000,
				quantity: 1,
			},
		],
	},
]
