import { describe, expect, it } from 'vitest';
import { ownerOfRequest, planGroupRebalance } from './group-owner.js';

const groups = (owners: (number | null)[]) => owners.map((owner, index) => ({ id: index + 1, owner }));
const loads = (people: number[], list: { id: number; owner: number | null }[], changes: Map<number, number>) => {
  const result = new Map(people.map((id) => [id, 0]));
  for (const group of list) {
    const owner = changes.get(group.id) ?? group.owner;
    if (owner !== null && result.has(owner)) result.set(owner, (result.get(owner) ?? 0) + 1);
  }
  return [...result.values()];
};

describe('planGroupRebalance', () => {
  it('bitta xodim bo\'lsa o\'zgarmaydi', () => {
    expect(planGroupRebalance([5], groups([null, null])).size).toBe(0);
  });

  it('egasi yo\'q guruhlar ikki xodimga teng bo\'linadi', () => {
    const list = groups([null, null, null, null, null]);
    const changes = planGroupRebalance([1, 2], list);
    expect(loads([1, 2], list, changes).sort()).toEqual([2, 3]);
  });

  it('uchinchi xodim qo\'shilganda eng yuklanganlardan guruh oladi', () => {
    const list = groups([1, 1, 1, 1, 2, 2]);
    const changes = planGroupRebalance([1, 2, 3], list);
    expect(loads([1, 2, 3], list, changes)).toEqual([2, 2, 2]);
    expect([...changes.values()].every((owner) => owner === 3)).toBe(true);
  });

  it('allaqachon teng bo\'lsa hech narsa ko\'chmaydi, to\'rtta xodimda ham', () => {
    expect(planGroupRebalance([1, 2], groups([1, 2, 1, 2])).size).toBe(0);
    const list = groups([null, null, null, null, null, null, null, null, null]);
    expect(loads([1, 2, 3, 4], list, planGroupRebalance([1, 2, 3, 4], list)).sort()).toEqual([2, 2, 2, 3]);
  });

  it('ro\'yxatdagi bo\'lmagan (ketgan) egasi guruhlari qayta beriladi', () => {
    const list = groups([9, 9, 1, 2]);
    const changes = planGroupRebalance([1, 2], list);
    expect(loads([1, 2], list, changes)).toEqual([2, 2]);
  });
});

describe('ownerOfRequest', () => {
  const accountant = { role: 'accountant', sub: 7 };
  it('moliyachi "all" yuborsa cheklov yo‘q (butun markaz)', () => {
    expect(ownerOfRequest({ user: accountant, headers: { 'x-owner-scope': 'all' } })).toBeUndefined();
  });
  it('sarlavhasiz yoki "mine" bo‘lsa faqat o‘ziniki', () => {
    expect(ownerOfRequest({ user: accountant, headers: {} })).toEqual({ role: 'accountant', userId: 7 });
    expect(ownerOfRequest({ user: accountant, headers: { 'x-owner-scope': 'mine' } })).toEqual({ role: 'accountant', userId: 7 });
  });
  it('menejer uchun sarlavha e‘tiborga olinmaydi', () => {
    expect(ownerOfRequest({ user: { role: 'manager', sub: 3 }, headers: { 'x-owner-scope': 'all' } })).toEqual({ role: 'manager', userId: 3 });
  });
});
