import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import { examKindOf, examSubjectsOf } from '../students/courses.js';
import { CourseCatalogService } from './course-catalog.service.js';

function build(...answers: unknown[]) {
  const queue = [...answers];
  const query = async () => queue.shift() ?? [];
  const dataSource = { query, transaction: async (run: (manager: { query: typeof query }) => unknown) => run({ query }) } as unknown as DataSource;
  return new CourseCatalogService(dataSource);
}

describe('CourseCatalogService', () => {
  it('noma\'lum kurs nomini rad etadi', async () => {
    const svc = build([{ name: 'IELTS' }]);
    await expect(svc.assertKnown(['IELTS', 'Yo\'q kurs'])).rejects.toThrow('Noma’lum kurs');
  });

  it('bir xil nomli kurs qo\'shishni rad etadi', async () => {
    const svc = build([{ one: 1 }]);
    await expect(svc.create({ name: 'IELTS', groupKey: 'english' })).rejects.toThrow('mavjud');
  });

  it('anketada tanlangan kursni o\'chirmaydi', async () => {
    const svc = build([{ id: 3, name: 'IELTS', groupKey: 'english', duration: '', examSubjects: [], skillsExam: true, isActive: true, monthlyPrice: 0, studentCount: 4 }]);
    await expect(svc.remove(3)).rejects.toThrow('faolsizlantiring');
  });
});

describe('katalog bo\'yicha hisoblash', () => {
  const catalog = [
    { name: 'Yangi kurs', subjects: ['Fizika'], skills: false },
    { name: 'Maxsus', subjects: ['Matematika', 'Fizika'], skills: true },
  ];

  it('imtihon fanlarini katalogdan oladi', () => {
    expect(examSubjectsOf(['Maxsus', 'Yangi kurs'], catalog)).toEqual(['Fizika', 'Matematika']);
  });

  it('skill testi katalogdagi belgidan aniqlanadi (kurs nomidan emas)', () => {
    expect(examKindOf(['Maxsus'], catalog)).toBe('skills');
    expect(examKindOf(['IELTS'], catalog)).toBe('standard');
  });
});
