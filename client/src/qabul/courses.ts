/**
 * Markaz kurslari (reklama plakatidan). Server bilan bir xil nomlar:
 * `server/src/students/courses.ts`. Imtihon fanlari kurslardan serverda hisoblanadi.
 */
export type CourseItem = { name: string; duration: string; subjects: string[] }
export type CourseGroup = { id: string; title: string; note?: string; accent: string; items: CourseItem[] }

const ENGLISH = 'Ingliz tili'

export const COURSE_GROUPS: CourseGroup[] = [
	{
		id: 'english', title: 'General English / IELTS / CEFR', accent: 'bg-blue-600',
		items: [
			// Daraja anketada tanlanmaydi: daraja testidan keyin mos guruhga qo'yiladi.
			{ name: 'General English', duration: '', subjects: [ENGLISH] },
			{ name: 'IELTS', duration: '5 oy', subjects: ['IELTS'] },
			{ name: 'CEFR', duration: '4 oy', subjects: [ENGLISH] },
			{ name: 'Speaking (for businessmen)', duration: '3 oy', subjects: [ENGLISH] },
		],
	},
	{
		id: 'sat', title: 'SAT kurslari', accent: 'bg-indigo-700',
		items: [
			{ name: 'SAT English', duration: '6–9 oy', subjects: [ENGLISH] },
			{ name: 'SAT Math', duration: '6–9 oy', subjects: ['Matematika'] },
		],
	},
	{
		id: 'languages', title: 'Boşqa til kurslari', accent: 'bg-sky-600',
		items: [
			{ name: 'Turk tili', duration: '3 oy', subjects: ['Turk tili'] },
			{ name: 'Koreys tili', duration: '4–6 oy', subjects: [] },
			{ name: 'Nemis tili', duration: '4–6 oy', subjects: [] },
			{ name: 'Rus tili (razgovor)', duration: '3 oy', subjects: [] },
		],
	},
	{
		id: 'kids', title: 'Kids guruhlari', note: '2-3-4-sinflar', accent: 'bg-orange-500',
		items: [
			{ name: 'Kids: Ingliz tili', duration: '9 oy', subjects: [] },
			{ name: 'Kids: Matematika', duration: '9 oy', subjects: [] },
			{ name: 'Kids: Rus tili', duration: '9 oy', subjects: [] },
			{ name: 'Kids: Koreys tili', duration: '9 oy', subjects: [] },
		],
	},
	{
		id: 'president', title: 'Prezident maktabi', accent: 'bg-orange-500',
		items: [{ name: 'Prezident maktabi: Matematika (PM)', duration: '5 oy', subjects: ['Matematika'] }],
	},
]

/** Maktab fanlari. Kurs turi (oddiy yoki milliy sertifikat) anketada tanlanmaydi, guruhga qo'yishda hal bo'ladi. */
export const SCHOOL_SUBJECTS: Array<{ label: string; examSubject: string }> = [
	{ label: 'Ona tili va adabiyot', examSubject: 'Ona tili va adabiyoti' },
	{ label: 'Matematika', examSubject: 'Matematika' },
	{ label: 'Biologiya', examSubject: 'Biologiya' },
	{ label: 'Kimyo', examSubject: 'Kimyo' },
	{ label: 'Tarix', examSubject: 'Tarix' },
	{ label: 'Huquq', examSubject: 'Huquq' },
	{ label: 'Rus tili', examSubject: 'Rus tili va adabiyoti' },
]
/** Hamma kurs nomlari va ularning imtihon fanlari. */
const ALL_COURSES: Array<{ name: string; subjects: string[] }> = [
	...COURSE_GROUPS.filter(group => group.id === 'english' || group.id === 'sat' || group.id === 'languages').flatMap(group => group.items),
	...SCHOOL_SUBJECTS.map(subject => ({ name: subject.label, subjects: [subject.examSubject] })),
	...COURSE_GROUPS.filter(group => group.id === 'kids' || group.id === 'president').flatMap(group => group.items),
]

export const COURSE_NAMES = ALL_COURSES.map(course => course.name)

export function examSubjectsOf(courses: string[]) {
	const chosen = new Set(courses)
	const subjects: string[] = []
	for (const course of ALL_COURSES) {
		if (!chosen.has(course.name)) continue
		for (const subject of course.subjects) if (!subjects.includes(subject)) subjects.push(subject)
	}
	return subjects
}
