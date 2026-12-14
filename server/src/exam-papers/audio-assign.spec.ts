import { describe, expect, it } from 'vitest';
import { assignAudio, parseAudioUrls } from './audio-assign.js';

describe('parseAudioUrls', () => {
  it('JSON va vergulli ro‘yxatni o‘qiydi, faqat o‘zimizning audio yo‘llarini qoldiradi', () => {
    expect(parseAudioUrls('["/uploads/a1-x.mp3","/uploads/b.wav"]')).toEqual(['/uploads/a1-x.mp3', '/uploads/b.wav']);
    expect(parseAudioUrls('/uploads/a.mp3,/uploads/b.m4a')).toEqual(['/uploads/a.mp3', '/uploads/b.m4a']);
    expect(parseAudioUrls('["https://evil.example/a.mp3","/uploads/../a.mp3","/uploads/a.png","/uploads/ok.ogg"]')).toEqual(['/uploads/ok.ogg']);
    expect(parseAudioUrls(undefined)).toEqual([]);
    expect(parseAudioUrls('')).toEqual([]);
  });

  it('takrorlarni olib tashlaydi va 8 tagacha cheklaydi', () => {
    expect(parseAudioUrls('["/uploads/a.mp3","/uploads/a.mp3"]')).toEqual(['/uploads/a.mp3']);
    const many = JSON.stringify(Array.from({ length: 12 }, (_, i) => `/uploads/f${i}.mp3`));
    expect(parseAudioUrls(many)).toHaveLength(8);
  });
});

describe('assignAudio', () => {
  const sections = [{ skill: 'listening' }, { skill: 'reading' }, { skill: 'listening' }, { skill: 'listening', audioUrl: '/uploads/own.mp3' }];

  it('bitta audio hamma Listening bo‘limiga qo‘yiladi, o‘zinikini bosmaydi', () => {
    const result = assignAudio(sections, ['/uploads/one.mp3']);
    expect(result.map((s) => (s as { audioUrl?: string }).audioUrl)).toEqual(['/uploads/one.mp3', undefined, '/uploads/one.mp3', '/uploads/own.mp3']);
  });

  it('bir nechta audio tartib bo‘yicha biriktiriladi', () => {
    const result = assignAudio(sections.slice(0, 3), ['/uploads/p1.mp3', '/uploads/p2.mp3']);
    expect(result.map((s) => (s as { audioUrl?: string }).audioUrl)).toEqual(['/uploads/p1.mp3', undefined, '/uploads/p2.mp3']);
  });

  it('audio yo‘q bo‘lsa hech narsa o‘zgarmaydi', () => {
    expect(assignAudio(sections, [])).toBe(sections);
  });
});
