import { describe, expect, it } from 'vitest';
import { audienceMatches, cleanIncludes, isAllowedVideoUrl, youtubeId } from './hr-guide-logic.js';

describe('youtubeId', () => {
  it('turli YouTube havolalaridan identifikator oladi', () => {
    expect(youtubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://youtu.be/dQw4w9WgXcQ?si=abc')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://m.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
  });

  it('YouTube bo‘lmagan yoki buzuq havolada null', () => {
    expect(youtubeId('https://vimeo.com/123456')).toBeNull();
    expect(youtubeId('salom')).toBeNull();
    expect(youtubeId('https://youtube.com/watch?v=<script>')).toBeNull();
  });
});

describe('isAllowedVideoUrl', () => {
  it('https havola va o‘zimiz yuklagan fayl qabul qilinadi', () => {
    expect(isAllowedVideoUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(true);
    expect(isAllowedVideoUrl('/uploads/abc-123.mp4')).toBe(true);
  });

  it('xavfli yoki shifrlanmagan havola rad etiladi', () => {
    expect(isAllowedVideoUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedVideoUrl('http://example.com/a.mp4')).toBe(false);
    expect(isAllowedVideoUrl('/uploads/../.env')).toBe(false);
  });
});

describe('audienceMatches', () => {
  it('kimga ko‘rinishini holat bo‘yicha aniqlaydi', () => {
    expect(audienceMatches('all', 'probation')).toBe(true);
    expect(audienceMatches('probation', 'probation')).toBe(true);
    expect(audienceMatches('probation', 'active')).toBe(false);
    expect(audienceMatches('active', 'leave')).toBe(true);
    expect(audienceMatches('active', 'probation')).toBe(false);
    expect(audienceMatches('all', 'dismissed')).toBe(false);
  });
});

describe('cleanIncludes', () => {
  const existing = [1, 2, 3, 4];
  it('boshqa lavozimlarni takrorsiz, tartib bilan qoldiradi', () => {
    expect(cleanIncludes([3, 2, 3], 1, existing)).toEqual([2, 3]);
  });
  it('bo‘lim egasi bo‘lgan lavozim va mavjud bo‘lmagan lavozim qo‘shilmaydi', () => {
    expect(cleanIncludes([1, 2, 99], 1, existing)).toEqual([2]);
  });
  it('egasi yo‘q bo‘limda (hammaga ochiq) faqat mavjudlar qoladi', () => {
    expect(cleanIncludes([4, 7], null, existing)).toEqual([4]);
    expect(cleanIncludes(undefined, null, existing)).toEqual([]);
  });
});
