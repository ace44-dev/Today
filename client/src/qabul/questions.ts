// Test savollari endi serverda (jadval `exam_questions`) saqlanadi va
// Akademik → "Test savollari" bo'limida tahrirlanadi.
export type TestQuestion = {
	prompt: string
	choices: string[]
	answerIndex: number
}
