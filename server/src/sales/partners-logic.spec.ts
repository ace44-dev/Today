import { describe, expect, it } from 'vitest';
import { partnerKind, partnerRewardFor } from './partners-logic.js';

describe('partnerKind', () => {
  it('student login is a student partner', () => {
    expect(partnerKind({ role: 'student' }, true)).toBe('student');
  });
  it('any staff account is a staff partner', () => {
    expect(partnerKind({ role: 'teacher' }, false)).toBe('staff');
    expect(partnerKind({ role: 'manager' }, false)).toBe('staff');
  });
  it('no account means an outside partner', () => {
    expect(partnerKind(null, false)).toBe('outside');
  });
});

describe('partnerRewardFor', () => {
  const lead = { partnerId: 4, studentId: 's-1' };
  it('pays the setting amount for a partner lead', () => {
    expect(partnerRewardFor(lead, { id: 4, studentId: null }, 30000)).toBe(30000);
  });
  it('pays nothing when the reward is off or the lead has no partner', () => {
    expect(partnerRewardFor(lead, { id: 4, studentId: null }, 0)).toBe(0);
    expect(partnerRewardFor({ partnerId: null, studentId: 's-1' }, null, 30000)).toBe(0);
  });
  it('pays nothing when the partner referred themselves', () => {
    expect(partnerRewardFor(lead, { id: 4, studentId: 's-1' }, 30000)).toBe(0);
  });
});

describe('partnerRewardFor anti-gaming', () => {
  const partner = { id: 4, studentId: null, userId: 12, phones: ['901112233'] };
  const lead = (o: Partial<{ phones: string[]; assigneeId: number | null }>) =>
    ({ partnerId: 4, studentId: 's-9', phones: ['907776655'], assigneeId: 3, ...o });
  it('pays nothing when the lead phone is the partner phone (own child)', () => {
    expect(partnerRewardFor(lead({ phones: ['907776655', '901112233'] }), partner, 30000)).toBe(0);
  });
  it('pays nothing when the partner is the seller of this lead', () => {
    expect(partnerRewardFor(lead({ assigneeId: 12 }), partner, 30000)).toBe(0);
  });
  it('still pays a genuine referral', () => {
    expect(partnerRewardFor(lead({}), partner, 30000)).toBe(30000);
  });
});
