import { describe, expect, it } from 'vitest';
import { analyzeExamAnswers, cefrToGroupLevel, findStopLevel, scoreExamAnswers, type ExamQuestion } from './exam-scoring.js';

// 40 savol: 4 daraja × 10 ta. To'g'ri javob har doim 0-variant.
const questions: ExamQuestion[] = Array.from({ length: 40 }, (_, id) => ({
  id,
  prompt: `Savol ${id + 1}`,
  choices: ['to‘g‘ri', 'a', 'b', 'c'],
  answerIndex: 0,
}));
const correctAnswers = questions.map((question) => question.answerIndex);
const wrong = (answer: number) => (answer + 1) % 4;

describe('scoreExamAnswers', () => {
  it('scores a fully correct test at level 4', () => {
    expect(scoreExamAnswers(questions, correctAnswers)).toEqual({
      score: 40,
      total: 40,
      reachedLevel: 4,
    });
  });

  it('stops at level 1 after three easy mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 3 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 37,
      total: 40,
      reachedLevel: 1,
    });
  });

  it('stops at level 2 after three medium mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index >= 10 && index < 13 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 37,
      total: 40,
      reachedLevel: 2,
    });
  });

  it('stops at level 3 after three hard mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index >= 20 && index < 23 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 37,
      total: 40,
      reachedLevel: 3,
    });
  });

  it('reaches level 4 with up to two mistakes per level', () => {
    const answers = correctAnswers.map((answer, index) =>
      index % 10 < 2 ? wrong(answer) : answer,
    );
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 32,
      total: 40,
      reachedLevel: 4,
    });
  });

  it('counts unanswered questions as mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 3 ? -1 : answer));
    expect(scoreExamAnswers(questions, answers).reachedLevel).toBe(1);
  });
});

describe('analyzeExamAnswers', () => {
  const topical = questions.map((question, id) => ({ ...question, topic: id < 5 ? 'Kasrlar' : id < 10 ? 'Tenglamalar' : id < 20 ? '' : 'Geometriya' }));

  it('reports levels, weakest topics first, and wrong questions', () => {
    const answers = correctAnswers.map((answer, index) => (index === 1 || index === 2 || index === 7 ? wrong(answer) : answer));
    const result = analyzeExamAnswers(topical, answers);
    expect(result.levels).toEqual([
      { level: 1, correct: 7, total: 10 },
      { level: 2, correct: 10, total: 10 },
      { level: 3, correct: 10, total: 10 },
      { level: 4, correct: 10, total: 10 },
    ]);
    expect(result.topics).toEqual([
      { topic: 'Kasrlar', correct: 3, total: 5 },
      { topic: 'Tenglamalar', correct: 4, total: 5 },
      { topic: 'Geometriya', correct: 20, total: 20 },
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
    Array.from({ length: 10 }, (_, i) => (i < correct ? 0 : wrong(0)) + 0 * n);

  it('does not stop while the level is unfinished', () => {
    expect(findStopLevel(questions, [wrong(0), wrong(0)], 4)).toBeNull();
  });

  it('stops when a finished level has fewer correct answers than the minimum', () => {
    expect(findStopLevel(questions, level(1, 3), 4)).toBe(1);
    expect(findStopLevel(questions, level(1, 3), 3)).toBeNull();
  });

  it('checks levels in order and finds the failing one', () => {
    expect(findStopLevel(questions, [...level(1, 9), ...level(2, 2)], 3)).toBe(2);
    expect(findStopLevel(questions, [...level(1, 9), ...level(2, 6)], 4)).toBeNull();
  });
});
