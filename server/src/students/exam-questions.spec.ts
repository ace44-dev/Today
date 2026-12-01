import { describe, expect, it } from 'vitest';
import { buildExamQuestions, scoreExamAnswers, SUBJECT_QUESTIONS } from './exam-questions.js';

describe('buildExamQuestions', () => {
  it('builds a deterministic 30-question test', () => {
    const first = buildExamQuestions('Matematika', 'student-1');
    const second = buildExamQuestions('Matematika', 'student-1');

    expect(first).toHaveLength(30);
    expect(first).toEqual(second);

    for (const question of first) {
      expect(question.choices).toHaveLength(4);
      expect(new Set(question.choices).size).toBe(4);
      expect(question.answerIndex).toBeGreaterThanOrEqual(0);
      expect(question.answerIndex).toBeLessThan(4);
    }
  });

  it('builds a full test for every configured subject', () => {
    for (const subject of Object.keys(SUBJECT_QUESTIONS)) {
      expect(buildExamQuestions(subject, 'student-1')).toHaveLength(30);
    }
  });

  it('returns no questions for an unknown subject', () => {
    expect(buildExamQuestions('Noma’lum fan', 'student-1')).toEqual([]);
  });
});

describe('scoreExamAnswers', () => {
  const questions = buildExamQuestions('Matematika', 'student-1');
  const correctAnswers = questions.map((question) => question.answerIndex);
  const wrong = (answer: number) => (answer + 1) % 4;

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
});
