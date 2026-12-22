import { describe, expect, it } from 'vitest';
import { groupOwnerSql } from './group-owner.js';

describe('groupOwnerSql', () => {
  it('menejer: o‘zinikiga yoki biriktirilmaganga', () => {
    expect(groupOwnerSql('g', { role: 'manager', userId: 7 })).toBe('(g.manager_user_id IS NULL OR g.manager_user_id = 7)');
  });
  it('moliyachi: o‘z ustuni', () => {
    expect(groupOwnerSql('ag', { role: 'accountant', userId: 9 })).toBe('(ag.accountant_user_id IS NULL OR ag.accountant_user_id = 9)');
  });
  it('superadmin va boshqa rollarda cheklov yo‘q', () => {
    expect(groupOwnerSql('g', { role: 'superadmin', userId: 1 })).toBe('TRUE');
    expect(groupOwnerSql('g', undefined)).toBe('TRUE');
  });
  it('yaroqsiz id bo‘lsa hech narsa ko‘rsatmaydi', () => {
    expect(groupOwnerSql('g', { role: 'manager', userId: Number.NaN })).toBe('FALSE');
  });
});
