import { describe, expect, it } from 'vitest';
import { scoreExamAnswers, type ExamQuestion } from './exam-scoring.js';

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
