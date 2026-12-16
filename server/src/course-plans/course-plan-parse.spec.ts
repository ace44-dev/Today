import { describe, expect, it } from 'vitest';
import { matchExistingIds, normalizeUnits, unitsFromRows } from './course-plan-parse.js';

describe('unitsFromRows', () => {
  it('sarlavha va daraja ustuni böyiça öqiydi', () => {
    const rows = [['№', 'Mavzu', 'Daraja'], ['1', 'Unit 1: Greetings', '1'], ['2', 'Unit 2: Family', '1'], ['3', 'Unit 3: Travel', '2']];
    expect(unitsFromRows(rows)).toEqual([
      { title: 'Unit 1: Greetings', level: 1 }, { title: 'Unit 2: Family', level: 1 }, { title: 'Unit 3: Travel', level: 2 },
    ]);
  });
  it('sarlavhasiz jadvalda raqam ustunini ötkazadi, böş qator orasidagi takrorni taşlaydi', () => {
    const rows = [['1', 'Kvadrat tenglamalar', '2 soat'], ['2', 'Viyet teoremasi'], ['', ''], ['3', 'Viyet teoremasi']];
    expect(unitsFromRows(rows).map((u) => u.title)).toEqual(['Kvadrat tenglamalar', 'Viyet teoremasi']);
  });
  it('ketma-ket takror qatorni tashlaydi', () => {
    expect(unitsFromRows([['Mavzu'], ['A mavzu'], ['A mavzu'], ['B mavzu']]).map((u) => u.title)).toEqual(['A mavzu', 'B mavzu']);
  });
  it('böş jadval xato beradi', () => {
    expect(() => unitsFromRows([['Mavzu'], ['']])).toThrow('Kamida');
  });
});

describe('normalizeUnits', () => {
  it('böşini taşlaydi, notöğri darajani null qiladi', () => {
    expect(normalizeUnits([{ title: '  Salomlaşiş  ', level: 9 }, { title: '' }, { id: 5, title: 'Oila', level: '2' }])).toEqual([
      { title: 'Salomlaşiş', level: null }, { id: 5, title: 'Oila', level: 2 },
    ]);
  });
  it('300 tadan köpni va uzun nomni rad etadi', () => {
    expect(() => normalizeUnits(Array.from({ length: 301 }, (_, i) => ({ title: `M${i}` })))).toThrow('300');
    expect(() => normalizeUnits([{ title: 'x'.repeat(241) }])).toThrow('240');
    expect(() => normalizeUnits('x')).toThrow('notöğri');
  });
});

describe('matchExistingIds', () => {
  it('nomi bir xil mavzuning eski id sini saqlaydi, takrorlarga alohida id beradi', () => {
    const existing = [{ id: 1, title: 'Unit 1' }, { id: 2, title: 'Unit 2' }, { id: 3, title: 'unit 2' }];
    const result = matchExistingIds(existing, [
      { title: 'UNIT 2', level: null }, { title: 'Unit 1', level: 1 }, { title: 'Unit 2', level: null }, { title: 'Unit 2', level: null }, { title: 'Yangi', level: null },
    ]);
    expect(result.map((u) => u.id)).toEqual([2, 1, 3, undefined, undefined]);
  });
  it('noma’lum id e’tiborga olinmaydi, nom böyiça moslanadi; bir id ikki marta berilmaydi', () => {
    const existing = [{ id: 1, title: 'A' }, { id: 2, title: 'B' }];
    const result = matchExistingIds(existing, [{ id: 999, title: 'B', level: null }, { id: 1, title: 'A', level: null }, { id: 1, title: 'A', level: null }]);
    expect(result.map((u) => u.id)).toEqual([2, 1, undefined]);
  });
});
