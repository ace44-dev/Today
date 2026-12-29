import { describe, expect, it } from 'vitest';
import { birthdayAnnouncement, birthdayToday, plainText, renderGreeting, turnsOn } from './hr-birthday-logic.js';

describe('birthday greetings', () => {
  it('matches month and day only', () => {
    expect(birthdayToday('1990-12-27', '2026-12-27')).toBe(true);
    expect(birthdayToday('1990-12-26', '2026-12-27')).toBe(false);
  });
  it('greets 29 February people on 28 February in non-leap years', () => {
    expect(birthdayToday('2000-02-29', '2027-02-28')).toBe(true);
    expect(birthdayToday('2000-02-29', '2028-02-28')).toBe(false);
    expect(birthdayToday('2000-02-29', '2028-02-29')).toBe(true);
  });
  it('counts the age reached today', () => {
    expect(turnsOn('1990-12-27', '2026-12-27')).toBe(36);
  });
  it('fills the template', () => {
    expect(renderGreeting('Hurmatli {ism}! {yosh} yoşingiz bilan!', { name: 'Ali', turns: 30 })).toBe('Hurmatli Ali! 30 yoşingiz bilan!');
    expect(renderGreeting('{ism} {ism}', { name: 'A<b>', turns: 1 })).toBe('A&lt;b&gt; A&lt;b&gt;');
    expect(renderGreeting('5 < 6, {ism}', { name: 'Ali', turns: 1 })).toBe('5 &lt; 6, Ali');
    expect(plainText(renderGreeting('5 < 6, {ism}', { name: 'A&B', turns: 1 }))).toBe('5 < 6, A&B');
  });
});

describe('birthdayAnnouncement: E’lonlarga tushadigan tabrik', () => {
  it('ism va lavozim bilan, xodimlar uchun', () => {
    expect(birthdayAnnouncement('Ali Valiyev', 'Moliyaçi')).toEqual({
      title: '🎂 Bugun Ali Valiyevning tug‘ilgan kuni',
      body: 'Hamkasbimiz Ali Valiyevni (Moliyaçi) tug‘ilgan kuni bilan tabriklaymiz! Sog‘lik, omad va yangi yutuqlar tilaymiz.',
    });
  });
  it('lavozim bölmasa qavssiz', () => {
    expect(birthdayAnnouncement('Ali', null).body).toBe('Hamkasbimiz Alini tug‘ilgan kuni bilan tabriklaymiz! Sog‘lik, omad va yangi yutuqlar tilaymiz.');
  });
});
