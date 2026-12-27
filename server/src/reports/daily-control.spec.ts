import { describe, expect, it } from 'vitest';
import { combineRetention } from './daily-control.js';

describe('Yoshulli kunlik nazorati: saqlab qolish', () => {
  it('menejerlar natijasini jamlaydi: foiz umumiy o‘quvchi soniga nisbatan', () => {
    expect(combineRetention([{ total: 40, retained: 36 }, { total: 10, retained: 5 }], 80))
      .toEqual({ total: 50, retained: 41, percent: 82, threshold: 80, passed: true });
  });

  it('chegaradan past bo‘lsa — bajarilmagan', () => {
    expect(combineRetention([{ total: 20, retained: 15 }], 80)).toMatchObject({ percent: 75, passed: false });
  });

  it('o‘quvchi yo‘q bo‘lsa foiz yo‘q', () => {
    expect(combineRetention([], 80)).toEqual({ total: 0, retained: 0, percent: null, threshold: 80, passed: false });
  });
});
