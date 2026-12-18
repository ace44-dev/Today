import { NotFoundException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import { FilialOwned, FilialOwnedGuard } from './filial-owned.guard.js';
import type { FilialScope } from './filial-scope.js';

class Controller {
  @FilialOwned('groups')
  byInt() {}
  @FilialOwned('student_intakes', { type: 'uuid' })
  byUuid() {}
  plain() {}
}

const UUID = '3d6c1c0e-1a2b-4c3d-8e9f-0a1b2c3d4e5f';
const scope = (ids: number[]): FilialScope => ({ ids, allowed: ids, all: false, writeId: ids.length === 1 ? ids[0] : null });

function run(handler: keyof Controller, params: Record<string, string>, userScope: FilialScope | undefined, rowFilial: number | null | 'none') {
  const calls: unknown[][] = [];
  const dataSource = {
    query: async (_sql: string, args: unknown[]) => {
      calls.push(args);
      return rowFilial === 'none' ? [] : [{ filial_id: rowFilial }];
    },
  };
  const guard = new FilialOwnedGuard(new Reflector(), dataSource as never);
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ params, filial: userScope }) }),
    getHandler: () => Controller.prototype[handler],
    getClass: () => Controller,
  } as unknown as ExecutionContext;
  return { result: guard.canActivate(context), calls };
}

describe('FilialOwnedGuard', () => {
  it('o‘z filialidagi yozuvga ruxsat beradi', async () => {
    expect(await run('byInt', { id: '5' }, scope([1]), 1).result).toBe(true);
  });

  it('boshqa filial yozuviga 404 beradi', async () => {
    await expect(run('byInt', { id: '5' }, scope([1]), 2).result).rejects.toBeInstanceOf(NotFoundException);
    await expect(run('byUuid', { id: UUID }, scope([2]), 1).result).rejects.toBeInstanceOf(NotFoundException);
  });

  it('bir nechta ko‘rinadigan filialdan birida bo‘lsa ruxsat beradi', async () => {
    expect(await run('byInt', { id: '5' }, scope([1, 2]), 2).result).toBe(true);
  });

  it('mavjud bo‘lmagan, umumiy (filialsiz) yoki noto‘g‘ri id ni o‘tkazadi (404/400 ni handler beradi)', async () => {
    expect(await run('byInt', { id: '5' }, scope([1]), 'none').result).toBe(true);
    expect(await run('byInt', { id: '5' }, scope([1]), null).result).toBe(true);
    const bad = run('byInt', { id: 'abc' }, scope([1]), 2);
    expect(await bad.result).toBe(true);
    expect(bad.calls).toHaveLength(0);
    const badUuid = run('byUuid', { id: '1; DROP TABLE x' }, scope([1]), 2);
    expect(await badUuid.result).toBe(true);
    expect(badUuid.calls).toHaveLength(0);
  });

  it('metadata yo‘q marshrutni va filialsiz so‘rovni tekshirmaydi', async () => {
    expect(await run('plain', { id: '5' }, scope([1]), 2).result).toBe(true);
    expect(await run('byInt', { id: '5' }, undefined, 2).result).toBe(true);
  });
});
