import { describe, expect, it } from 'vitest';
import { UsersService } from './users.service.js';

const FILIALS = [
  { id: 1, name: 'Urganch' },
  { id: 2, name: 'Shovot' },
];

/** `resolveFilials` faqat `dataSource.query` ni ishlatadi: faol filiallar jadvalini taqlid qilamiz. */
function service() {
  const dataSource = {
    query: async (_sql: string, params: unknown[]) => FILIALS.filter((row) => (params[0] as number[]).includes(row.id)),
  };
  return new UsersService({} as never, dataSource as never, {} as never, {} as never);
}

type Resolve = (role: string, input: { filialId?: number; filialIds?: number[] }, current: { filialId: number | null; filialIds: number[] } | null) => Promise<{
  filialId: number | null;
  filialIds: number[];
  filialName: string | null;
  branchName: string | null;
}>;
const resolve = (role: string, input: Parameters<Resolve>[1], current: Parameters<Resolve>[2] = null) =>
  ((service() as unknown as { resolveFilials: Resolve }).resolveFilials)(role, input, current);

describe('xodim filiali', () => {
  it('markaziy rol filialsiz qoladi va filial bersa rad etiladi', async () => {
    expect(await resolve('superadmin', {})).toMatchObject({ filialId: null, filialIds: [], branchName: null });
    await expect(resolve('warehouse', { filialId: 1 })).rejects.toThrow('markaziy');
  });

  it('oddiy rolda aynan bitta filial majburiy', async () => {
    await expect(resolve('manager', {})).rejects.toThrow('Filialni tanlang');
    expect(await resolve('manager', { filialId: 2 })).toMatchObject({ filialId: 2, filialIds: [2], filialName: 'Shovot' });
    await expect(resolve('manager', { filialIds: [1, 2] })).rejects.toThrow('bitta filialda');
    await expect(resolve('manager', { filialId: 99 })).rejects.toThrow('topilmadi');
  });

  it('rol almashganda hozirgi filial saqlanadi', async () => {
    expect(await resolve('examiner', {}, { filialId: 1, filialIds: [] })).toMatchObject({ filialId: 1 });
    expect(await resolve('manager', {}, { filialId: null, filialIds: [2] })).toMatchObject({ filialId: 2 });
    await expect(resolve('manager', {}, { filialId: null, filialIds: [1, 2] })).rejects.toThrow('Filialni tanlang');
  });

  it('yurist bir nechta filialga biriktiriladi, filialId bo‘sh qoladi', async () => {
    expect(await resolve('yurist', { filialIds: [2, 1] })).toMatchObject({ filialId: null, filialIds: [1, 2], filialName: 'Urganch, Shovot' });
    await expect(resolve('yurist', {})).rejects.toThrow('Filialni tanlang');
  });

  it('kitob buyurtmachisi uchun filial nomi filialdan hosil bo‘ladi', async () => {
    expect(await resolve('branch', { filialId: 2 })).toMatchObject({ branchName: 'Shovot filiali' });
  });
});
