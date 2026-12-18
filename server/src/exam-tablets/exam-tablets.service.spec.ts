import { describe, expect, it } from 'vitest';
import type { DataSource } from 'typeorm';
import { buildScope } from '../filials/filial-scope.js';
import { ExamTabletsService } from './exam-tablets.service.js';

/** Javoblar ketma-ket beriladi: har `query` chaqiruvi keyingisini oladi. */
function build(...answers: unknown[]) {
  const queue = [...answers];
  const dataSource = { query: async () => queue.shift() ?? [] } as unknown as DataSource;
  return new ExamTabletsService(dataSource);
}

describe('ExamTabletsService.create', () => {
  const urganch = buildScope([1, 2], '1');

  it('imtihon planshetini imtihon o\'tmaydigan filialda qo\'shishni rad etadi', async () => {
    const svc = build([{ hostsExams: false }]);
    await expect(svc.create({ name: 'Imtihon 1', kind: 'imtihon' }, urganch)).rejects.toThrow('faqat imtihon');
  });

  it('bir nechta filial ko\'rinib turganda filial tanlashni so\'raydi', async () => {
    const svc = build();
    await expect(svc.create({ name: 'Qabul 1', kind: 'qabul' }, buildScope([1, 2], 'all'))).rejects.toThrow('Filialni tanlang');
  });

  it('bo\'sh nomni rad etadi', async () => {
    await expect(build().create({ name: '   ', kind: 'qabul' }, urganch)).rejects.toThrow('nomini');
  });

  it('shu filialda bir xil nomni rad etadi', async () => {
    const svc = build([{ one: 1 }]);
    await expect(svc.create({ name: 'Qabul 1', kind: 'qabul' }, urganch)).rejects.toThrow('nomli planşet');
  });
});

describe('ExamTabletsService.remove', () => {
  it('testi ketayotgan planshetni o\'chirmaydi', async () => {
    const svc = build([{ id: 3, online: false, assignment: { studentId: 'x' } }]);
    await expect(svc.remove(3)).rejects.toThrow('test ketyapti');
  });

  it('yoniq planshetni o\'chirmaydi', async () => {
    const svc = build([{ id: 3, online: true, assignment: null }]);
    await expect(svc.remove(3)).rejects.toThrow('yoniq');
  });
});
