import { describe, expect, it } from 'vitest';
import { passPercentOf } from './exam-papers.service.js';

describe("passPercentOf: xodim varag'idagi o'tish foizi", () => {
  it("bo'sh qiymat jarimasiz (null)", () => {
    expect(passPercentOf(null)).toBeNull();
    expect(passPercentOf(undefined)).toBeNull();
    expect(passPercentOf('')).toBeNull();
  });
  it('1–100 butun son qabul qilinadi', () => {
    expect(passPercentOf(70)).toBe(70);
    expect(passPercentOf('100')).toBe(100);
  });
  it("chegaradan tashqari yoki kasr rad etiladi", () => {
    expect(() => passPercentOf(0)).toThrow();
    expect(() => passPercentOf(101)).toThrow();
    expect(() => passPercentOf(55.5)).toThrow();
  });
});
