import { describe, expect, it } from 'vitest';

import { sniffOffice } from './office-sniff.js';

const zip = (...entries: string[]) => Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(26), ...entries.map((e) => Buffer.from(`${e}\0\0`, 'latin1'))]);

describe('sniffOffice: Word, Excel, PowerPoint (ichidagi tarkib bo‘yicha)', () => {
  it('docx, xlsx, pptx ni taniydi', () => {
    expect(sniffOffice(zip('[Content_Types].xml', 'word/document.xml'))).toBe('docx');
    expect(sniffOffice(zip('[Content_Types].xml', 'xl/workbook.xml'))).toBe('xlsx');
    expect(sniffOffice(zip('[Content_Types].xml', 'ppt/presentation.xml'))).toBe('pptx');
  });
  it('macro (vbaProject.bin) bor faylni rad etadi', () => {
    expect(sniffOffice(zip('word/document.xml', 'word/vbaProject.bin'))).toBeNull();
  });
  it('oddiy zip, PDF va eski doc ni qabul qilmaydi', () => {
    expect(sniffOffice(zip('readme.txt'))).toBeNull();
    expect(sniffOffice(Buffer.from('%PDF-1.7 aaaaaaaaaaaaaaaa'))).toBeNull();
    expect(sniffOffice(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]))).toBeNull();
  });
});
