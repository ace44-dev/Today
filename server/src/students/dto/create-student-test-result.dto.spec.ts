import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { EXAM_LEVEL_COUNT, EXAM_QUESTIONS_PER_LEVEL } from '../../exam/exam-scoring.js';
import { CreateStudentTestResultDto, MAX_TEST_ANSWERS } from './create-student-test-result.dto.js';

const check = (count: number) => validate(plainToInstance(CreateStudentTestResultDto, { subject: 'Matematika', answers: Array.from({ length: count }, () => 0) }));

describe('CreateStudentTestResultDto', () => {
  it('to‘liq test (3 bosqich × 15 savol) javoblari qabul qilinadi', async () => {
    expect(MAX_TEST_ANSWERS).toBe(EXAM_LEVEL_COUNT * EXAM_QUESTIONS_PER_LEVEL);
    expect(MAX_TEST_ANSWERS).toBe(45);
    expect(await check(45)).toHaveLength(0);
  });

  it('savollar sonidan ko‘p javob rad etiladi', async () => {
    expect(await check(MAX_TEST_ANSWERS + 1)).not.toHaveLength(0);
  });
});
