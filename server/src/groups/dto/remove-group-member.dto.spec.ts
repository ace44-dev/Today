import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { DEPARTURE_REASONS } from '../departure-reasons.js';
import { RemoveGroupMemberDto } from './group.dto.js';

const check = (body: Record<string, unknown>) => validate(plainToInstance(RemoveGroupMemberDto, body));

describe('RemoveGroupMemberDto', () => {
  it('har bir tanilgan sabab qabul qilinadi, izoh ixtiyoriy', async () => {
    for (const reason of Object.keys(DEPARTURE_REASONS)) {
      expect(await check({ reason })).toHaveLength(0);
    }
    expect(await check({ reason: 'price', note: 'Oyligi yetmadi' })).toHaveLength(0);
  });

  it('sabab majburiy: yöq yoki noma’lum bölsa rad etiladi', async () => {
    expect(await check({})).not.toHaveLength(0);
    expect(await check({ reason: 'xohlamadi' })).not.toHaveLength(0);
    expect(await check({ reason: '' })).not.toHaveLength(0);
  });

  it('bir nechta sabab ro‘yxat bilan beriladi', async () => {
    expect(await check({ reasons: ['price', 'c_abc'] })).toHaveLength(0);
    expect(await check({ reasons: [] })).not.toHaveLength(0);
    expect(await check({ reasons: ['a'.repeat(41)] })).not.toHaveLength(0);
  });

  it('izoh 300 belgidan oşmasin', async () => {
    expect(await check({ reason: 'other', note: 'a'.repeat(300) })).toHaveLength(0);
    expect(await check({ reason: 'other', note: 'a'.repeat(301) })).not.toHaveLength(0);
  });
});
