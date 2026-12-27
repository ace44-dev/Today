import { describe, expect, it } from 'vitest';
import { cardDigits, effectiveReward, formatSum, maskCard, partnerLeadStage, partnerSiteLink, walletOf } from './partner-bot-logic.js';

describe('partner bot logic', () => {
  it('karta raqamini 16 ta raqamdan oladi, bo‘sh joy va chiziqni tashlaydi', () => {
    expect(cardDigits('8600 1234 5678 9012')).toBe('8600123456789012');
    expect(cardDigits('9860-1234-5678-9012')).toBe('9860123456789012');
    expect(cardDigits('8600 1234 5678')).toBeNull();
    expect(cardDigits('8600 1234 5678 9012 3')).toBeNull();
    expect(cardDigits('karta yo‘q')).toBeNull();
  });

  it('kartaning faqat boshi va oxiri ko‘rinadi', () => {
    expect(maskCard('8600123456789012')).toBe('8600 •••• •••• 9012');
  });

  it('hamyon: jami, to‘langan va qoldiq', () => {
    expect(walletOf([
      { amount: 50000, paidAt: null },
      { amount: 30000, paidAt: '2026-12-01' },
      { amount: 20000, paidAt: null },
    ])).toEqual({ earned: 100000, paid: 30000, balance: 70000 });
    expect(walletOf([])).toEqual({ earned: 0, paid: 0, balance: 0 });
  });

  it('summa bo‘sh joy bilan, so‘m qo‘shilib yoziladi', () => {
    expect(formatSum(1250000)).toBe('1 250 000 söm');
    expect(formatSum(0)).toBe('0 söm');
  });

  it('havola sayt manzilidan quriladi, oxiridagi / tashlanadi', () => {
    expect(partnerSiteLink('https://todaytalim.uz/', 'ab12cd')).toBe('https://todaytalim.uz/kurs?h=ab12cd');
    expect(partnerSiteLink(undefined, 'ab12cd')).toBe('https://todaytalim.uz/kurs?h=ab12cd');
  });

  it('hamkor uchun alohida summa bo‘lsa o‘sha, bo‘lmasa umumiy summa', () => {
    expect(effectiveReward(100000, 50000)).toBe(100000);
    expect(effectiveReward(0, 50000)).toBe(0);
    expect(effectiveReward(null, 50000)).toBe(50000);
    expect(effectiveReward(undefined, 50000)).toBe(50000);
  });

  it('lid bosqichi: to‘ladi > yozildi > keldi > rad etdi > bog‘lanilmoqda > yangi', () => {
    const base = { status: 'new', visitedAt: null, studentId: null, rewarded: false };
    expect(partnerLeadStage(base)).toBe('new');
    expect(partnerLeadStage({ ...base, status: 'callback' })).toBe('contacting');
    expect(partnerLeadStage({ ...base, status: 'visit_planned' })).toBe('contacting');
    expect(partnerLeadStage({ ...base, status: 'rejected' })).toBe('rejected');
    expect(partnerLeadStage({ ...base, status: 'rejected', visitedAt: '2026-12-01' })).toBe('visited');
    expect(partnerLeadStage({ ...base, status: 'enrolled', visitedAt: '2026-12-01', studentId: 'x' })).toBe('enrolled');
    expect(partnerLeadStage({ ...base, status: 'enrolled', studentId: 'x', rewarded: true })).toBe('paid');
  });
});
