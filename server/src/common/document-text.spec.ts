import { describe, expect, it } from 'vitest';
import { deflateRawSync } from 'node:zlib';
import { detectDocType, docxToText, textToPages } from './document-text.js';

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Sinov uchun eng oddiy ZIP (bitta fayl) yasaydi. */
function zipOf(name: string, content: string, deflate: boolean): Buffer {
  const raw = Buffer.from(content, 'utf8');
  const data = deflate ? deflateRawSync(raw) : raw;
  const nameBuf = Buffer.from(name);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(deflate ? 8 : 0, 8);
  local.writeUInt32LE(crc32(raw), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(raw.length, 22); local.writeUInt16LE(nameBuf.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(deflate ? 8 : 0, 10);
  central.writeUInt32LE(crc32(raw), 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(nameBuf.length, 28);
  const centralAt = local.length + nameBuf.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + nameBuf.length, 12); end.writeUInt32LE(centralAt, 16);
  return Buffer.concat([local, nameBuf, data, central, nameBuf, end]);
}

const body = (paragraphs: string[]) => `<?xml version="1.0"?><w:document><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`;

describe('detectDocType', () => {
  it('turini nomiga emas, mazmuniga qarab aniqlaydi', () => {
    expect(detectDocType(Buffer.from('%PDF-1.7 ...'))).toBe('pdf');
    expect(detectDocType(zipOf('word/document.xml', body(['a']), true))).toBe('docx');
    expect(detectDocType(Buffer.from('1. Savol\nA) bir'))).toBe('txt');
    expect(detectDocType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 1]))).toBeNull();
  });
});

describe('docxToText', () => {
  it('paragraflarni qatorlarga ajratadi va belgilarni tiklaydi', () => {
    const xml = body(['1. What is 2 &lt; 3 &amp; 4?', 'A) Yes', 'Javob: A']);
    for (const deflate of [true, false]) {
      expect(docxToText(zipOf('word/document.xml', xml, deflate))).toBe('1. What is 2 < 3 & 4?\nA) Yes\nJavob: A\n');
    }
  });

  it('jadval katagi va tabni ajratadi', () => {
    const xml = '<w:document><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>1</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>B</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>';
    expect(docxToText(zipOf('word/document.xml', xml, true)).replace(/\s+/g, ' ').trim()).toBe('1 B');
  });

  it('docx bo‘lmagan zip yoki buzilgan faylni aniq xato bilan rad etadi', () => {
    expect(() => docxToText(zipOf('other.txt', 'x', true))).toThrow(/Word fayl/);
    expect(() => docxToText(Buffer.from('PK\x03\x04 buzilgan'))).toThrow(/Word fayl/);
  });
});

describe('textToPages', () => {
  it('qator chegarasida bo‘ladi va bo‘sh matnga bo‘sh ro‘yxat beradi', () => {
    expect(textToPages('')).toEqual([]);
    const lines = Array.from({ length: 10 }, (_, i) => `${i + 1}. ${'x'.repeat(300)}`).join('\n');
    const pages = textToPages(lines, 1000);
    expect(pages.length).toBeGreaterThan(2);
    expect(pages.every((page) => page.length <= 1000)).toBe(true);
    expect(pages.join('\n')).toBe(lines);
  });

  it('juda uzun bitta qatorni ham bo‘ladi', () => {
    const pages = textToPages('y'.repeat(6000), 2500);
    expect(pages.map((page) => page.length)).toEqual([2500, 2500, 1000]);
  });
});
