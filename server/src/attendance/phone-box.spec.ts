import { describe, expect, it } from 'vitest';
import { isPhoneQr, isPhoneStart, phoneQrUrl, phoneStateOf, summarizePhones } from './phone-box.js';

const row = (patch: Partial<Parameters<typeof phoneStateOf>[0]> = {}) => ({
  attendance: 'present', handedAt: null, reason: null, hasPhone: null, bringsPhone: null, ...patch,
});

describe('phoneStateOf', () => {
  it('topshirgan o‘quvchiga o‘qituvchi tegmaydi', () => {
    expect(phoneStateOf(row({ handedAt: '2026-12-31T08:50:00Z' }))).toBe('handed');
    expect(phoneStateOf(row({ handedAt: '2026-12-31T08:50:00Z', reason: 'sent' }))).toBe('handed');
  });
  it('kelmagan o‘quvchi hisobga kirmaydi', () => {
    expect(phoneStateOf(row({ attendance: 'absent' }))).toBe('skip');
  });
  it('telefoni yo‘q yoki olib kelmaydi deb yozilgan bo‘lsa so‘ralmaydi', () => {
    expect(phoneStateOf(row({ hasPhone: false }))).toBe('skip');
    expect(phoneStateOf(row({ hasPhone: true, bringsPhone: false }))).toBe('skip');
  });
  it('o‘qituvchi tanlagan sabab ko‘rinadi', () => {
    expect(phoneStateOf(row({ reason: 'not_brought' }))).toBe('not_brought');
    expect(phoneStateOf(row({ reason: 'sent' }))).toBe('sent');
  });
  it('kelgan, topshirmagan va javobi noma’lum o‘quvchi tekshiriladi', () => {
    expect(phoneStateOf(row())).toBe('check');
    expect(phoneStateOf(row({ attendance: 'late', hasPhone: true, bringsPhone: true }))).toBe('check');
    expect(phoneStateOf(row({ attendance: null }))).toBe('check');
  });
});

describe('isPhoneStart', () => {
  it('quti QR kodidan kelgan /start buyrug‘ini taniydi', () => {
    expect(isPhoneStart('/start phone')).toBe(true);
    expect(isPhoneStart('/start phone_2')).toBe(true);
    expect(isPhoneStart('/start@today_bot phone')).toBe(true);
  });
  it('oddiy /start va boshqa matnni o‘tkazib yuboradi', () => {
    expect(isPhoneStart('/start')).toBe(false);
    expect(isPhoneStart('/start lead_5')).toBe(false);
    expect(isPhoneStart('phone')).toBe(false);
    expect(isPhoneStart(undefined)).toBe(false);
  });
});

describe('phoneQrUrl', () => {
  it('bot nomidan t.me havolasini tuzadi', () => {
    expect(phoneQrUrl('@today_bot')).toBe('https://t.me/today_bot?start=phone');
    expect(phoneQrUrl('today_bot')).toBe('https://t.me/today_bot?start=phone');
  });
});

describe('summarizePhones', () => {
  it('holatlarni sanaydi, skip kirmaydi', () => {
    expect(summarizePhones(['handed', 'handed', 'check', 'no_phone', 'not_brought', 'sent', 'skip'])).toEqual({
      handed: 2, check: 1, noPhone: 1, notBrought: 1, sent: 1,
    });
  });
});

describe('isPhoneQr', () => {
  it('quti QR kodini taniydi', () => {
    expect(isPhoneQr('https://t.me/TodayEdubot?start=phone')).toBe(true);
    expect(isPhoneQr('t.me/TodayEdubot?start=phone_2')).toBe(true);
  });
  it('boshqa QR kodni rad etadi', () => {
    expect(isPhoneQr('https://t.me/TodayEdubot?start=lead_5')).toBe(false);
    expect(isPhoneQr('https://example.com/?start=phone')).toBe(false);
    expect(isPhoneQr('')).toBe(false);
  });
});
