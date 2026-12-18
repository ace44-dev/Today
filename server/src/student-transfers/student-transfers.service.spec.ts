import { describe, expect, it, vi } from 'vitest';
import { StudentTransfersService } from './student-transfers.service.js';
import type { FilialScope } from '../filials/filial-scope.js';

const scope = (allowed: number[]): FilialScope => ({ ids: allowed, allowed, all: true, writeId: allowed.length === 1 ? allowed[0] : null });
const STUDENT = '11111111-1111-4111-8111-111111111111';

function service(rows: (sql: string) => unknown) {
  const query = vi.fn(async (sql: string) => rows(sql));
  const dataSource = { query, transaction: async (work: (m: { query: typeof query }) => unknown) => work({ query }) };
  return { svc: new StudentTransfersService(dataSource as never), query };
}

describe('StudentTransfersService', () => {
  it('rejects a request for a student of another filial', async () => {
    const { svc } = service((sql) => (sql.includes('FROM student_intakes') ? [{ id: STUDENT, fullName: 'A', filialId: 2 }] : []));
    await expect(svc.create({ studentId: STUDENT, toFilialId: 1 }, scope([1]), 7)).rejects.toThrow('sizning filialingizda emas');
  });

  it('rejects a request to the same filial', async () => {
    const { svc } = service((sql) => (sql.includes('FROM student_intakes') ? [{ id: STUDENT, fullName: 'A', filialId: 1 }] : []));
    await expect(svc.create({ studentId: STUDENT, toFilialId: 1 }, scope([1]), 7)).rejects.toThrow('allaqaçon şu filialda');
  });

  it('refuses a second open request for the same student', async () => {
    const { svc } = service((sql) => {
      if (sql.includes('FROM student_intakes')) return [{ id: STUDENT, fullName: 'A', filialId: 1 }];
      if (sql.includes('FROM filials')) return [{ id: 2 }];
      if (sql.includes("status = 'pending'")) return [{ id: 5 }];
      return [];
    });
    await expect(svc.create({ studentId: STUDENT, toFilialId: 2 }, scope([1]), 7)).rejects.toThrow('allaqaçon yuborilgan');
  });

  it('lets only the receiving filial approve', async () => {
    const pending = { id: 3, student_id: STUDENT, from_filial_id: 1, to_filial_id: 2, status: 'pending', full_name: 'A', to_name: 'Shovot' };
    const { svc, query } = service((sql) => (sql.includes('FROM student_transfers t') ? [pending] : []));
    await expect(svc.approve(3, {}, scope([1]), 7)).rejects.toThrow('qabul qiluvchi filial');
    expect(query.mock.calls.some(([sql]) => String(sql).includes('UPDATE student_intakes'))).toBe(false);
  });

  it('refuses a stale request after the student moved', async () => {
    const pending = { id: 3, student_id: STUDENT, from_filial_id: 1, to_filial_id: 2, status: 'pending', full_name: 'A', to_name: 'Shovot' };
    const { svc } = service((sql) => {
      if (sql.includes('FROM student_transfers t')) return [pending];
      if (sql.includes('FOR UPDATE') && sql.includes('student_intakes')) return [{ filialId: 3 }];
      return [];
    });
    await expect(svc.approve(3, {}, scope([2]), 7)).rejects.toThrow('eskirgan');
  });

  it('moves the student with the records on approval', async () => {
    const pending = { id: 3, student_id: STUDENT, from_filial_id: 1, to_filial_id: 2, status: 'pending', full_name: 'A', to_name: 'Shovot' };
    const { svc, query } = service((sql) => {
      if (sql.includes('FROM student_transfers t') && sql.includes('FOR UPDATE')) return [pending];
      if (sql.includes('FOR UPDATE') && sql.includes('student_intakes')) return [{ filialId: 1 }];
      if (sql.includes('DELETE FROM group_members')) return [[{ group_id: 9 }], 1];
      return [];
    });
    await svc.approve(3, { note: 'ok' }, scope([2]), 7);
    const sqls = query.mock.calls.map(([sql]) => String(sql));
    expect(sqls.some((sql) => sql.includes('INSERT INTO group_departures'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('UPDATE student_intakes SET filial_id'))).toBe(true);
    expect(sqls.some((sql) => sql.includes('UPDATE school_students SET filial_id'))).toBe(true);
    expect(sqls.some((sql) => sql.includes("SET status = 'approved'"))).toBe(true);
  });
});
