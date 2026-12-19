import { describe, expect, it } from 'vitest';
import { parseAudioMap, resolveRoles } from './import-meta.js';

describe('resolveRoles', () => {
  it('berilgan rolni oladi, bo‘lmasa fayl nomidan aniqlaydi', () => {
    expect(resolveRoles(undefined, ['part1.docx', 'javoblar.txt', 'Answer Key.pdf', 'monkey.docx', 'reading-key.pdf', 'cevaplar.txt', 'antworten.txt', 'Ответы.docx', 'Lösungen.pdf'])).toEqual(['questions', 'key', 'key', 'questions', 'key', 'key', 'key', 'key', 'key']);
    expect(resolveRoles('["key","questions"]', ['a.docx', 'javoblar.docx'])).toEqual(['key', 'questions']);
    expect(resolveRoles('buzuq', ['a.docx'])).toEqual(['questions']);
  });
});

describe('parseAudioMap', () => {
  it('faqat o‘zimiz yuklagan audio yo‘llarini qoldiradi va fayllar soniga moslaydi', () => {
    expect(parseAudioMap('["/uploads/a1.mp3",null,"https://evil.example/a.mp3","/uploads/b.png"]', 5)).toEqual(['/uploads/a1.mp3', null, null, null, null]);
    expect(parseAudioMap(undefined, 2)).toEqual([null, null]);
  });
});
