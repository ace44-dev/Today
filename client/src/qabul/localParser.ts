import type { StudentForm } from './student'
import { KHOREZM_DISTRICTS } from '../admin/khorezmAddress'

const FIELD_LABELS: Partial<Record<keyof StudentForm, string[]>> = {
	full_name: [
		'F.I.Sh',
		'FISH',
		'ism familiya',
		'familiya ism',
		"to'liq ism",
		'ismi',
		'ism',
	],
	phone1: ['telefon 1', 'telefon', 'tel', 'raqam'],
	phone2: ['telefon 2', "qo'shimcha telefon"],
	birth_date: ["tug'ilgan sana", "tug'ilgan yili", "tug'ilgan kun"],
	district: ['tuman'],
	mahalla: ['mahalla'],
	street: ["ko'cha", 'manzil'],
	house_no: ['uy raqami', 'uy'],
	school: ['maktab', "o'qish joyi", "o'qigan joyi"],
	grade: ['sinf', 'kurs'],
	father_name: ['ota ismi', 'otasi', 'otaning ismi'],
	father_job: ['ota kasbi', 'otaning kasbi'],
	father_phone: ['ota telefoni', 'otasi telefoni'],
	mother_name: ['ona ismi', 'onasi', 'onaning ismi'],
	mother_job: ['ona kasbi', 'onaning kasbi'],
	mother_phone: ['ona telefoni', 'onasi telefoni'],
	goal: ['maqsad', 'nima uchun', 'maqsadi'],
	source: ['qayerdan eshitdi', 'qayerdan bildi', 'manba'],
}

const SUBJECTS = [
	'Ona tili va adabiyoti',
	'Fizika',
	'Rus tili va adabiyoti',
	'IELTS',
	'Tarix',
	'Biologiya',
	'Huquq',
	'Geografiya',
	'Matematika',
	'Kimyo',
	'Ingliz tili',
	'Turk tili',
]

function normalizeApostrophes(value: string) {
	return value.replace(/[‘’`´ʻʼ]/g, "'")
}

function findLabelValue(text: string, labels: string[]) {
	for (const label of labels) {
		const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
		const match = text.match(
			new RegExp(`(?:^|[\\n;])\\s*${escaped}\\s*[:\\-]\\s*([^\\n;]+)`, 'i'),
		)
		if (match?.[1]?.trim()) return match[1].trim()
	}
	return ''
}

export function parseStudentTranscript(
	transcript: string,
): Partial<StudentForm> {
	const result: Partial<StudentForm> = {}
	const text = transcript.trim()

	for (const [key, labels] of Object.entries(FIELD_LABELS) as [
		keyof StudentForm,
		string[],
	][]) {
		const value = findLabelValue(text, labels)
		if (value) (result as Record<string, unknown>)[key] = value
	}

	if (!result.full_name) {
		const spokenName = text.match(/(?:mening\s+ismim|ismim|o'quvchi\s+ismi|o‘quvchi\s+ismi)\s*(?:—|[-:,]?\s+)([^\n.;]+)/i)?.[1]
		const cleanedName = spokenName?.replace(/\s+(?:telefon|raqam|tug'|tug‘|manzil|maktab|sinf|tuman|mahalla|ko'cha|ko‘cha|fan|maqsad)\b.*$/i, '').trim()
		if (cleanedName) result.full_name = cleanedName.split(/\s+/).slice(0, 4).join(' ').replace(/[,;:.\s]+$/, '')
	}

	if (!result.grade) {
		const grade = text.match(/\b(\d{1,2})\s*[- ]?sinf(?:da|dan|ni|ning|i)?\b/i)?.[1]
		if (grade) result.grade = `${Number(grade)}-sinf`
	}

	if (!result.school) {
		const school = text.match(/\b(\d{1,3})\s*[- ]?maktab(?:da|dan|ni|ning|i)?\b/i)?.[1]
		if (school) result.school = `${Number(school)}-maktab`
	}

	// Ota/ona yoniga yozilgan telefon: «otamning telefoni +998 90 …», «onasi 91 123 45 67».
	let phoneText = text
	for (const [key, word] of [['father_phone', 'ot(?:a|am|asi|aning|amning)'], ['mother_phone', 'on(?:a|am|asi|aning|amning)']] as const) {
		const near = phoneText.match(new RegExp(`\\b${word}\\b[^\\n.;]{0,40}?((?:\\+?998[\\s()-]*)?(?:\\d[\\s()-]*){9})`, 'i'))
		if (near?.[1]) {
			if (!result[key]) result[key] = near[1].replace(/[\s()-]/g, '')
			phoneText = phoneText.replace(near[1], ' ')
		}
	}

	const phones = phoneText.match(/(?:\+?998[\s()-]*)?(?:\d[\s()-]*){9}/g) ?? []
	const normalizedPhones = phones
		.map(phone => phone.replace(/[\s()-]/g, ''))
		.filter(Boolean)
	if (!result.phone1 && normalizedPhones[0]) result.phone1 = normalizedPhones[0]
	if (!result.phone2 && normalizedPhones[1]) result.phone2 = normalizedPhones[1]

	if (!result.birth_date) {
		const birth = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/)
		if (birth) result.birth_date = `${birth[1].padStart(2, '0')}.${birth[2].padStart(2, '0')}.${birth[3]}`
	}

	if (!result.district) {
		const lowered = normalizeApostrophes(text.toLocaleLowerCase('uz'))
		const named = KHOREZM_DISTRICTS.filter(district => lowered.includes(normalizeApostrophes(district.split(' ')[0].toLocaleLowerCase('uz'))))
		const candidates = named.length > 1
			? named.filter(district => (district.endsWith('shahri') ? /\bshahar/.test(lowered) : /\btuman/.test(lowered)))
			: named
		if (candidates.length === 1) result.district = candidates[0]
	}

	if (!result.goal) {
		const goal = text.match(/maqsadim\s*[:,-]?\s*([^\n.;]+)/i)?.[1]?.trim()
		if (goal) result.goal = goal
	}

	const matchedSubjects = SUBJECTS.filter(subject =>
		text.toLocaleLowerCase('uz').includes(subject.toLocaleLowerCase('uz')),
	)
	if (matchedSubjects.length) result.subjects = matchedSubjects

	if (/\brus(?:cha| tilida)?\b/i.test(text)) result.medium = 'Rus'
	else if (/\bo'zbek(?:cha| tilida)?\b/i.test(text)) result.medium = "O'zbek"

	const source = ['Telegram', 'Instagram', 'Televidenie', "Do'stimdan"].find(
		item => text.toLocaleLowerCase('uz').includes(item.toLocaleLowerCase('uz')),
	)
	if (!result.source && source) result.source = source

	return result
}
