import { describe, expect, it } from 'vitest';
import { CABIN_MAX, cabinFull, noShowPenalty, supportKpiEarned, validHour } from './support-logic.js';
import { canRetry } from '../topic-tests/topic-test-logic.js';

describe('cabinFull', () => {
  it('kabina 5 o‘quvchigacha: sig‘im 5 dan katta bo‘lsa ham 5', () => {
    expect(CABIN_MAX).toBe(5);
    expect(cabinFull(4, 5)).toBe(false);
    expect(cabinFull(5, 5)).toBe(true);
    expect(cabinFull(5, 8)).toBe(true);
    expect(cabinFull(2, 3)).toBe(false);
    expect(cabinFull(3, 3)).toBe(true);
  });
});

describe('noShowPenalty', () => {
  it('faqat "boraman" deb tasdiqlab kelmaganga jeton ayriladi', () => {
    expect(noShowPenalty('yes', false, 5)).toBe(5);
    expect(noShowPenalty('yes', true, 5)).toBe(0);
    expect(noShowPenalty('no', false, 5)).toBe(0);
    expect(noShowPenalty('pending', false, 5)).toBe(0);
    expect(noShowPenalty(null, false, 5)).toBe(0);
    expect(noShowPenalty('yes', false, 0)).toBe(0);
  });
});

describe('supportKpiEarned', () => {
  it('90% va undan yuqori', () => {
    expect(supportKpiEarned(89.9)).toBe(false);
    expect(supportKpiEarned(90)).toBe(true);
  });
});

describe('validHour', () => {
  it('0–23 butun son', () => {
    expect(validHour(11)).toBe(true);
    expect(validHour(24)).toBe(false);
    expect(validHour(-1)).toBe(false);
    expect(validHour(10.5)).toBe(false);
  });
});

describe('canRetry', () => {
  it('past natijadan keyin qayta o‘tish yakunlansa test yana ochiladi', () => {
    expect(canRetry(null)).toBe(false);
    expect(canRetry({ passed: true, makeupStatus: 'done' })).toBe(false);
    expect(canRetry({ passed: false, makeupStatus: 'open' })).toBe(false);
    expect(canRetry({ passed: false, makeupStatus: 'assigned' })).toBe(false);
    expect(canRetry({ passed: false, makeupStatus: null })).toBe(false);
    expect(canRetry({ passed: false, makeupStatus: 'done' })).toBe(true);
  });
});
