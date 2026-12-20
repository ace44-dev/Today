import { BadRequestException } from '@nestjs/common';
import { inflateRawSync } from 'node:zlib';

export type DocType = 'pdf' | 'docx' | 'txt';

const MAX_XML_BYTES = 20 * 1024 * 1024;
const PAGE_CHARS = 2500;

/** Fayl turini mazmunidan aniqlaydi (nomiga ishonmaydi): PDF, DOCX (zip) yoki oddiy matn. */
export function detectDocType(buffer: Buffer): DocType | null {
  if (buffer.length < 4) return buffer.length > 0 && !buffer.includes(0) ? 'txt' : null;
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04) return 'docx';
  return buffer.subarray(0, 4096).includes(0) ? null : 'txt';
}

/** ZIP ichidan bitta faylni o'qiydi (faqat saqlangan yoki deflate). Topilmasa `null`. */
function readZipEntry(zip: Buffer, name: string): Buffer | null {
  const searchFrom = Math.max(0, zip.length - 65557);
  let eocd = -1;
  for (let i = zip.length - 22; i >= searchFrom; i -= 1) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) return null;
  const count = zip.readUInt16LE(eocd + 10);
  let pos = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && pos + 46 <= zip.length; n += 1) {
    if (zip.readUInt32LE(pos) !== 0x02014b50) return null;
    const method = zip.readUInt16LE(pos + 10);
    const compSize = zip.readUInt32LE(pos + 20);
    const rawSize = zip.readUInt32LE(pos + 24);
    const nameLen = zip.readUInt16LE(pos + 28);
    const extraLen = zip.readUInt16LE(pos + 30);
    const commentLen = zip.readUInt16LE(pos + 32);
    const localAt = zip.readUInt32LE(pos + 42);
    const entryName = zip.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');
    if (entryName === name) {
      if (rawSize > MAX_XML_BYTES || localAt + 30 > zip.length) return null;
      const dataAt = localAt + 30 + zip.readUInt16LE(localAt + 26) + zip.readUInt16LE(localAt + 28);
      const data = zip.subarray(dataAt, dataAt + compSize);
      if (method === 0) return Buffer.from(data);
      if (method === 8) return inflateRawSync(data, { maxOutputLength: MAX_XML_BYTES });
      return null;
    }
    pos += 46 + nameLen + extraLen + commentLen;
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** DOCX dan matnni oladi: har paragraf yangi qatorda, jadval katagi tab bilan ajraladi. */
export function docxToText(buffer: Buffer): string {
  let xml: Buffer | null;
  try { xml = readZipEntry(buffer, 'word/document.xml'); } catch { xml = null; }
  if (!xml) throw new BadRequestException('Word faylni o‘qib bo‘lmadi (buzilgan yoki .docx emas). Uni .docx yoki PDF qilib qayta saqlang.');
  return xml.toString('utf8')
    .replace(/<w:tab\b[^>]*\/>/g, '\t')
    .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
    .replace(/<\/w:tc>/g, '\t')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
      if (code[0] === '#') {
        const value = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : match;
      }
      return ENTITIES[code.toLowerCase()] ?? match;
    })
    .replace(/[ \t]+\n/g, '\n');
}

/** Matnni ~2500 belgili "sahifalarga" bo'ladi (qator chegarasida), AI qismlarga ajratishi uchun. */
export function textToPages(text: string, size = PAGE_CHARS): string[] {
  const lines = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').split('\n');
  const pages: string[] = [];
  let current = '';
  const flush = () => { if (current.trim()) pages.push(current.trim()); current = ''; };
  for (const line of lines) {
    for (let at = 0; at < Math.max(line.length, 1); at += size) {
      const piece = line.slice(at, at + size);
      if (current && current.length + piece.length + 1 > size) flush();
      current += `${current ? '\n' : ''}${piece}`;
    }
  }
  flush();
  return pages;
}
