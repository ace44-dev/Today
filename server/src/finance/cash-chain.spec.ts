import { describe, expect, it } from 'vitest';
import { handoverTargets } from './cash-chain.js';

describe('handoverTargets', () => {
  it('sends an accountant to the chief accountant when there is one', () => {
    expect(handoverTargets('accountant', true)).toEqual(['chief_accountant']);
  });
  it('lets an accountant hand to the owner when no chief accountant works', () => {
    expect(handoverTargets('accountant', false)).toEqual(['superadmin']);
  });
  it('sends the chief accountant to the owner', () => {
    expect(handoverTargets('chief_accountant', true)).toEqual(['superadmin']);
  });
  it('sends other cash holders to the chief accountant', () => {
    expect(handoverTargets('manager', true)).toEqual(['chief_accountant']);
  });
});
