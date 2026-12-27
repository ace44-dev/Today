import { describe, expect, it } from 'vitest';
import { capacityError, CAPACITY_ERROR, isGroupCapacity } from './group-capacity.js';

describe('guruh sig‘imi', () => {
  it('faqat 16, 18, 20, 24', () => {
    expect([16, 18, 20, 24].every(isGroupCapacity)).toBe(true);
    expect([5, 15, 17, 25, 80].some(isGroupCapacity)).toBe(false);
  });
  it('yangi guruhda ro‘yxatdan tashqari son rad etiladi', () => {
    expect(capacityError(6)).toBe(CAPACITY_ERROR);
    expect(capacityError(20)).toBeNull();
  });
  it('mavjud guruhning eski sig‘imi o‘zgarmasa tegilmaydi, o‘zgarsa ro‘yxatdan bo‘ladi', () => {
    expect(capacityError(80, { capacity: 80 })).toBeNull();
    expect(capacityError(30, { capacity: 80 })).toBe(CAPACITY_ERROR);
    expect(capacityError(24, { capacity: 80 })).toBeNull();
  });
});
