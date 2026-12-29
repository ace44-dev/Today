import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { sniffOffice } from './office-sniff.js';

export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
export const AUDIO_MAX_BYTES = 30 * 1024 * 1024;
/** Yo'riqnoma videolari (MP4, WEBM). Kattaroq videolar uchun YouTube havolasi tavsiya etiladi. */
export const VIDEO_MAX_BYTES = 150 * 1024 * 1024;

/** Video imzosi: MP4/MOV (`ftyp`) yoki WEBM (EBML). */
function sniffVideo(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') return 'mp4';
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'webm';
  return null;
}

/** Kengaytma emas, fayl ichidagi imzo (magic bytes) bo'yicha turini aniqlaymiz. */
function sniff(buffer: Buffer): { ext: string; kind: 'image' | 'document' | 'audio' } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg', kind: 'image' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', kind: 'image' };
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', kind: 'image' };
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return { ext: 'pdf', kind: 'document' };
  // Audio (Listening): MP3 (ID3 yoki kadr), OGG, WAV, M4A/MP4
  if (buffer.subarray(0, 3).toString('latin1') === 'ID3' || (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) return { ext: 'mp3', kind: 'audio' };
  if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return { ext: 'ogg', kind: 'audio' };
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WAVE') return { ext: 'wav', kind: 'audio' };
  if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') return { ext: 'm4a', kind: 'audio' };
  return null;
}

@Injectable()
export class UploadsService {
  /** Faylni tekshirib diskka saqlaydi va uning URL yo'lini (`/uploads/<nom>`) qaytaradi. */
  async save(file: Express.Multer.File | undefined, kind: 'image' | 'document' | 'audio' | 'video' | 'office') {
    if (!file) throw new BadRequestException('Fayl tanlanmagan.');
    if (kind === 'office') {
      const ext = sniffOffice(file.buffer);
      if (!ext) throw new BadRequestException('Faqat Word (docx), Excel (xlsx) yoki PowerPoint (pptx) fayl yuklaş mumkin. Macro’li fayllar qabul qilinmaydi.');
      if (file.size > DOCUMENT_MAX_BYTES) throw new BadRequestException(`Fayl hajmi ${DOCUMENT_MAX_BYTES / 1024 / 1024} MB dan oşmasligi kerak.`);
      return this.write(file, ext);
    }
    if (kind === 'video') {
      const ext = sniffVideo(file.buffer);
      if (!ext) throw new BadRequestException('Faqat MP4 yoki WEBM video yuklaş mumkin.');
      if (file.size > VIDEO_MAX_BYTES) throw new BadRequestException(`Video hajmi ${VIDEO_MAX_BYTES / 1024 / 1024} MB dan oşmasligi kerak. Katta video uçun YouTube havolasini qöying.`);
      return this.write(file, ext);
    }
    const found = sniff(file.buffer);
    if (!found || found.kind !== kind) {
      throw new BadRequestException(
        kind === 'image' ? 'Faqat JPG, PNG yoki WEBP rasm yuklaş mumkin.' : kind === 'audio' ? 'Faqat MP3, M4A, OGG yoki WAV audio yuklaş mumkin.' : 'Faqat PDF fayl yuklaş mumkin.',
      );
    }
    const limit = kind === 'image' ? IMAGE_MAX_BYTES : kind === 'audio' ? AUDIO_MAX_BYTES : DOCUMENT_MAX_BYTES;
    if (file.size > limit) throw new BadRequestException(`Fayl hajmi ${limit / 1024 / 1024} MB dan oşmasligi kerak.`);

    return this.write(file, found.ext);
  }

  private async write(file: Express.Multer.File, ext: string) {
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${ext}`;
    await writeFile(join(UPLOAD_DIR, name), file.buffer);
    return { url: `/uploads/${name}`, size: file.size, name: file.originalname };
  }

  /** Serverning o'zi yaratgan MP3 (masalan, savol ovozi) ni saqlaydi; foydalanuvchi yuklamasi emas, shuning uchun imzo tekshirilmaydi. */
  async saveGeneratedMp3(buffer: Buffer) {
    return this.saveGeneratedAudio(buffer, 'mp3');
  }

  /** Serverning o'zi yaratgan WAV (Gemini ovozi) ni saqlaydi. */
  async saveGeneratedWav(buffer: Buffer) {
    return this.saveGeneratedAudio(buffer, 'wav');
  }

  private async saveGeneratedAudio(buffer: Buffer, ext: 'mp3' | 'wav') {
    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${ext}`;
    await writeFile(join(UPLOAD_DIR, name), buffer);
    return `/uploads/${name}`;
  }

  /** Almashtirilgan yoki o'chirilgan fayl diskda to'planib qolmasligi uchun. Boshqa URL (data:, http) tegilmaydi. */
  async remove(url: string | null | undefined) {
    if (!url?.startsWith('/uploads/')) return;
    const name = basename(url);
    if (name !== url.slice('/uploads/'.length)) return;
    await unlink(join(UPLOAD_DIR, name)).catch(() => undefined);
  }
}
