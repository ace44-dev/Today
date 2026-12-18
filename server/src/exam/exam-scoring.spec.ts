import { describe, expect, it } from 'vitest';
import { analyzeExamAnswers, cefrToGroupLevel, findStopLevel, levelSizes, maxWrongToPass, requiredCorrect, scoreExamAnswers, type ExamQuestion } from './exam-scoring.js';

// 45 savol: 3 bosqich × 15 ta. To'g'ri javob har doim 0-variant.
const questions: ExamQuestion[] = Array.from({ length: 45 }, (_, id) => ({
  id,
  prompt: `Savol ${id + 1}`,
  choices: ['töğri', 'a', 'b', 'c'],
  answerIndex: 0,
}));
const correctAnswers = questions.map((question) => question.answerIndex);
const wrong = (answer: number) => (answer + 1) % 4;

describe('scoreExamAnswers', () => {
  it('scores a fully correct test at level 4', () => {
    expect(scoreExamAnswers(questions, correctAnswers)).toEqual({
      score: 45,
      total: 45,
      reachedLevel: 4,
    });
  });

  it('stops at level 1 after four first-stage mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 4 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 41,
      total: 45,
      reachedLevel: 1,
    });
  });

  it('stops at level 2 after four second-stage mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index >= 15 && index < 19 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 41,
      total: 45,
      reachedLevel: 2,
    });
  });

  it('stops at level 3 after four third-stage mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index >= 30 && index < 34 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 41,
      total: 45,
      reachedLevel: 3,
    });
  });

  it('reaches level 4 with up to three mistakes per stage (12 of 15)', () => {
    const answers = correctAnswers.map((answer, index) =>
      index % 15 < 3 ? wrong(answer) : answer,
    );
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 36,
      total: 45,
      reachedLevel: 4,
    });
  });

  it('counts unanswered questions as mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 4 ? -1 : answer));
    expect(scoreExamAnswers(questions, answers).reachedLevel).toBe(1);
  });
});

describe('analyzeExamAnswers', () => {
  const topical = questions.map((question, id) => ({ ...question, topic: id < 5 ? 'Kasrlar' : id < 10 ? 'Tenglamalar' : id < 20 ? '' : 'Geometriya' }));

  it('reports levels, weakest topics first, and wrong questions', () => {
    const answers = correctAnswers.map((answer, index) => (index === 1 || index === 2 || index === 7 ? wrong(answer) : answer));
    const result = analyzeExamAnswers(topical, answers);
    expect(result.levels).toEqual([
      { level: 1, correct: 12, total: 15 },
      { level: 2, correct: 15, total: 15 },
      { level: 3, correct: 15, total: 15 },
    ]);
    expect(result.topics).toEqual([
      { topic: 'Kasrlar', correct: 3, total: 5 },
      { topic: 'Tenglamalar', correct: 4, total: 5 },
      { topic: 'Geometriya', correct: 25, total: 25 },
    ]);
    expect(result.wrong).toEqual(['Savol 2', 'Savol 3', 'Savol 8']);
  });

  it('skips topics for questions without one and caps wrong list at 8', () => {
    const result = analyzeExamAnswers(questions, correctAnswers.map(wrong));
    expect(result.topics).toEqual([]);
    expect(result.wrong).toHaveLength(8);
  });
});

describe('cefrToGroupLevel', () => {
  it('maps CEFR levels onto the 1–4 group scale', () => {
    expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => cefrToGroupLevel(level, true))).toEqual([1, 1, 2, 3, 4, 4]);
  });

  it('drops one level when the claim is not confirmed, never below 1', () => {
    expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((level) => cefrToGroupLevel(level, false))).toEqual([1, 1, 1, 2, 3, 3]);
  });

  it('treats an unknown level as the lowest', () => {
    expect(cefrToGroupLevel('??', true)).toBe(1);
  });
});

describe('findStopLevel', () => {
  const level = (n: number, correct: number) =>
    Array.from({ length: 15 }, (_, i) => (i < correct ? 0 : wrong(0)) + 0 * n);

  it('does not stop while the level is unfinished', () => {
    expect(findStopLevel(questions, [wrong(0), wrong(0)], 4)).toBeNull();
  });

  it('stops when a finished level has fewer correct answers than the minimum', () => {
    expect(findStopLevel(questions, level(1, 5), 6)).toBe(1);
    expect(findStopLevel(questions, level(1, 5), 5)).toBeNull();
  });

  it('checks levels in order and finds the failing one', () => {
    expect(findStopLevel(questions, [...level(1, 14), ...level(2, 4)], 6)).toBe(2);
    expect(findStopLevel(questions, [...level(1, 14), ...level(2, 9)], 6)).toBeNull();
  });
});

// Bankda savol kam bo'lsa bosqichlar 15 tadan kichik bo'lishi mumkin: 10, 11, 10 (jami 31).
const uneven: ExamQuestion[] = [10, 11, 10].flatMap((size, levelIndex) =>
  Array.from({ length: size }, (_, i) => ({
    id: levelIndex * 100 + i,
    prompt: `Savol ${levelIndex + 1}.${i + 1}`,
    choices: ['töğri', 'a', 'b', 'c'],
    answerIndex: 0,
    level: levelIndex + 1,
  })),
);
const unevenCorrect = uneven.map((question) => question.answerIndex);

describe('moslashuvchan bosqich o\'lchami', () => {
  it('counts questions per level from the stored level', () => {
    expect(levelSizes(uneven)).toEqual([10, 11, 10]);
  });

  it('falls back to 15 per stage for old tests without level', () => {
    expect(levelSizes(questions)).toEqual([15, 15, 15]);
  });

  it('allows 20% mistakes per stage, scaled to its size', () => {
    expect(maxWrongToPass(15)).toBe(3);
    expect(maxWrongToPass(11)).toBe(2);
    expect(maxWrongToPass(10)).toBe(2);
    expect(maxWrongToPass(5)).toBe(1);
  });

  it('scales the examiner minimum to the stage size', () => {
    expect(requiredCorrect(12, 15)).toBe(12);
    expect(requiredCorrect(12, 10)).toBe(8);
    expect(requiredCorrect(6, 5)).toBe(2);
  });

  it('reaches level 4 with two mistakes in a 10-question stage', () => {
    const answers = unevenCorrect.map((answer, index) => (index < 2 ? (answer + 1) % 4 : answer));
    expect(scoreExamAnswers(uneven, answers)).toEqual({ score: 29, total: 31, reachedLevel: 4 });
  });

  it('stops at level 1 with three mistakes in a 10-question stage', () => {
    const answers = unevenCorrect.map((answer, index) => (index < 3 ? (answer + 1) % 4 : answer));
    expect(scoreExamAnswers(uneven, answers).reachedLevel).toBe(1);
  });

  it('finds the stop level using the real stage boundaries', () => {
    // 1-bosqich (10 ta) to'liq to'g'ri, 2-bosqich (11 ta) hammasi xato -> 2-bosqichda to'xtaydi.
    const answers = unevenCorrect.map((answer, index) => (index >= 10 && index < 21 ? (answer + 1) % 4 : index >= 21 ? -1 : answer));
    expect(findStopLevel(uneven, answers, 12)).toBe(2);
  });
});
