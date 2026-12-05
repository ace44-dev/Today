import type { CefrLevel, SkillName } from './flowTypes'

export type SkillQuestion = { prompt: string; choices: string[]; answer: number }
export type SkillPassage = {
	/** Listening: ovoz fayli bo'lmasa `text` brauzer ovozi bilan o'qib beriladi, o'quvchiga ko'rsatilmaydi. */
	text: string
	audioUrl?: string
	questions: SkillQuestion[]
}

/**
 * NAMUNA savollar (mock). Haqiqiy savollar bazasi backend tayyor bo'lgach
 * `GET /qabul/cefr-test?level=B1` dan keladi (qarang: docs/qabul.md).
 * Test o'quvchining aytgan darajasiga mos passage'larni beradi.
 */
export const SKILL_BANK: Record<SkillName, Record<CefrLevel, SkillPassage>> = {
	listening: {
		A1: { text: 'Hello, my name is Anna. I am ten years old. I live in London with my mother and my father.', questions: [
			{ prompt: 'How old is Anna?', choices: ['Nine', 'Ten', 'Eleven'], answer: 1 },
			{ prompt: 'Where does Anna live?', choices: ['In London', 'In Paris', 'In Rome'], answer: 0 },
		] },
		A2: { text: 'Last Saturday we went to the market. My sister bought some apples and I bought a blue hat. Then we had lunch in a small cafe.', questions: [
			{ prompt: 'What did the speaker buy?', choices: ['Apples', 'A blue hat', 'A book'], answer: 1 },
			{ prompt: 'Where did they have lunch?', choices: ['At home', 'At school', 'In a cafe'], answer: 2 },
		] },
		B1: { text: 'I used to play football every weekend, but I hurt my knee last year. Now I swim twice a week, and my doctor says it is much better for my leg.', questions: [
			{ prompt: 'Why did the speaker stop playing football?', choices: ['He lost interest', 'He injured his knee', 'He moved abroad'], answer: 1 },
			{ prompt: 'How often does he swim?', choices: ['Every day', 'Once a week', 'Twice a week'], answer: 2 },
		] },
		B2: { text: 'Although the museum was crowded, we managed to see the main exhibition. If I had known how popular it was, I would have booked tickets online instead of queueing for two hours.', questions: [
			{ prompt: 'What does the speaker regret?', choices: ['Visiting the museum', 'Not booking tickets in advance', 'Going alone'], answer: 1 },
			{ prompt: 'How long did they wait?', choices: ['About an hour', 'Two hours', 'All day'], answer: 1 },
		] },
		C1: { text: 'The proposal has been met with considerable scepticism, not because its aims are unreasonable, but because the funding mechanism remains vague. Critics argue that without transparency, public trust will inevitably erode.', questions: [
			{ prompt: 'Why is the proposal criticised?', choices: ['Its aims are unrealistic', 'Its funding is unclear', 'It is too expensive'], answer: 1 },
			{ prompt: 'What do critics fear?', choices: ['Loss of public trust', 'Rising taxes', 'Staff shortages'], answer: 0 },
		] },
		C2: { text: 'Far from being a mere stylistic flourish, the author\'s deliberate ambiguity compels the reader to confront the unreliability of memory itself, rendering any definitive interpretation untenable.', questions: [
			{ prompt: 'What is the effect of the ambiguity?', choices: ['It confuses the plot', 'It questions memory\'s reliability', 'It shortens the novel'], answer: 1 },
			{ prompt: 'What does the speaker say about interpretation?', choices: ['It is straightforward', 'It cannot be definitive', 'It is unnecessary'], answer: 1 },
		] },
	},
	reading: {
		A1: { text: 'Tom has a dog. The dog is big and brown. Tom likes to play with his dog in the park.', questions: [
			{ prompt: 'What colour is the dog?', choices: ['Black', 'Brown', 'White'], answer: 1 },
			{ prompt: 'Where do they play?', choices: ['In the park', 'At school', 'At home'], answer: 0 },
		] },
		A2: { text: 'The library opens at nine o\'clock and closes at six. On Sundays it is closed. Students can borrow up to three books for two weeks.', questions: [
			{ prompt: 'When is the library closed?', choices: ['On Saturdays', 'On Sundays', 'On Mondays'], answer: 1 },
			{ prompt: 'How many books can students borrow?', choices: ['Two', 'Three', 'Five'], answer: 1 },
		] },
		B1: { text: 'Many people think that learning a language is only about memorising words. In fact, regular speaking practice is just as important, because it helps you remember words and use them naturally.', questions: [
			{ prompt: 'What is the main idea?', choices: ['Only vocabulary matters', 'Speaking practice is also important', 'Languages are easy to learn'], answer: 1 },
			{ prompt: 'What does speaking practice help with?', choices: ['Remembering and using words', 'Writing faster', 'Reading aloud'], answer: 0 },
		] },
		B2: { text: 'Remote work has transformed the way companies operate. While it offers flexibility, some employees report feeling isolated, and managers struggle to maintain team cohesion without regular face-to-face contact.', questions: [
			{ prompt: 'What problem do some employees report?', choices: ['Lower salaries', 'Isolation', 'Longer commutes'], answer: 1 },
			{ prompt: 'What do managers find difficult?', choices: ['Hiring', 'Keeping the team united', 'Paying on time'], answer: 1 },
		] },
		C1: { text: 'The economist contended that short-term incentives, however attractive, rarely produce lasting behavioural change; sustainable shifts, he argued, demand structural reform of the surrounding institutions.', questions: [
			{ prompt: 'What does the economist believe lasting change requires?', choices: ['Bigger incentives', 'Institutional reform', 'Public campaigns'], answer: 1 },
			{ prompt: 'How does he view short-term incentives?', choices: ['Ineffective in the long run', 'Always harmful', 'Essential'], answer: 0 },
		] },
		C2: { text: 'Notwithstanding its apparent simplicity, the poem resists paraphrase: its syntax, at once elliptical and insistent, enacts the very hesitation it ostensibly describes.', questions: [
			{ prompt: 'Why does the poem resist paraphrase?', choices: ['It is very long', 'Its form mirrors its subject', 'It uses old words'], answer: 1 },
			{ prompt: 'How is its syntax described?', choices: ['Plain and simple', 'Elliptical yet insistent', 'Random'], answer: 1 },
		] },
	},
}

export const SKILL_LABEL: Record<SkillName, string> = { listening: 'Listening', reading: 'Reading' }
