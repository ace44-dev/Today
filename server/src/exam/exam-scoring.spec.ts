import { describe, expect, it } from 'vitest';
import { scoreExamAnswers, type ExamQuestion } from './exam-scoring.js';

// 30 savol: 10 ta oson, 10 ta o'rta, 10 ta murakkab. To'g'ri javob har doim 0-variant.
const questions: ExamQuestion[] = Array.from({ length: 30 }, (_, id) => ({
  id,
  prompt: `Savol ${id + 1}`,
  choices: ['to‘g‘ri', 'a', 'b', 'c'],
  answerIndex: 0,
}));
const correctAnswers = questions.map((question) => question.answerIndex);
const wrong = (answer: number) => (answer + 1) % 4;

describe('scoreExamAnswers', () => {
  it('scores a fully correct test at level 3', () => {
    expect(scoreExamAnswers(questions, correctAnswers)).toEqual({
      score: 30,
      total: 30,
      reachedLevel: 3,
    });
  });

  it('stops at level 1 after three easy mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 3 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 27,
      total: 30,
      reachedLevel: 1,
    });
  });

  it('stops at level 2 after three medium mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index >= 10 && index < 13 ? wrong(answer) : answer));
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 27,
      total: 30,
      reachedLevel: 2,
    });
  });

  it('reaches level 3 with up to two mistakes per level', () => {
    const answers = correctAnswers.map((answer, index) =>
      (index < 8 && index % 4 === 0) || (index >= 10 && index < 12) ? wrong(answer) : answer,
    );
    expect(scoreExamAnswers(questions, answers)).toEqual({
      score: 26,
      total: 30,
      reachedLevel: 3,
    });
  });

  it('counts unanswered questions as mistakes', () => {
    const answers = correctAnswers.map((answer, index) => (index < 3 ? -1 : answer));
    expect(scoreExamAnswers(questions, answers).reachedLevel).toBe(1);
  });
});
