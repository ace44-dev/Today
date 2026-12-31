import { describe, expect, it } from 'vitest';
import { fineIncreases, fineMessage } from './hr-fine-notify.js';

describe('fine notifications', () => {
  it('reports only the added part of a grown fine', () => {
    expect(fineIncreases({ late: 5000 }, { late: 12000, absent: 0 })).toEqual([{ kind: 'late', added: 7000 }]);
  });
  it('stays quiet when a fine is unchanged or smaller', () => {
    expect(fineIncreases({ late: 5000 }, { late: 5000 })).toEqual([]);
    expect(fineIncreases({ late: 9000 }, { late: 4000 })).toEqual([]);
  });
  it('treats a new kind as fully added', () => {
    expect(fineIncreases({}, { absent: 50000 })).toEqual([{ kind: 'absent', added: 50000 }]);
  });
  it('ignores fines HR has waived', () => {
    expect(fineIncreases({}, { late: 12000, absent: 50000 }, ['late'])).toEqual([{ kind: 'absent', added: 50000 }]);
  });
  it('writes a readable message', () => {
    const text = fineMessage([{ kind: 'late', added: 7000 }], { late: '3 marta, jami 21 daqiqa kech qoldi' });
    expect(text).toContain('Kechikiş');
    expect(text).toMatch(/7\s000 söm/);
    expect(text).toContain('21 daqiqa');
  });
});
