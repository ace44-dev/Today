import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

export const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;

/** Kengaytma emas, fayl ichidagi imzo (magic bytes) bo'yicha turini aniqlaymiz. */
function sniff(buffer: Buffer): { ext: string; kind: 'image' | 'document' } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { ext: 'jpg', kind: 'image' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png', kind: 'image' };
  if (buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') return { ext: 'webp', kind: 'image' };
  if (buffer.subarray(0, 5).toString('latin1') === '%PDF-') return { ext: 'pdf', kind: 'document' };
  return null;
}

@Injectable()
export class UploadsService {
  /** Faylni tekshirib diskka saqlaydi va uning URL yo'lini (`/uploads/<nom>`) qaytaradi. */
  async save(file: Express.Multer.File | undefined, kind: 'image' | 'document') {
    if (!file) throw new BadRequestException('Fayl tanlanmagan.');
    const found = sniff(file.buffer);
    if (!found || found.kind !== kind) {
      throw new BadRequestException(
        kind === 'image' ? 'Faqat JPG, PNG yoki WEBP rasm yuklash mumkin.' : 'Faqat PDF fayl yuklash mumkin.',
      );
    }
    const limit = kind === 'image' ? IMAGE_MAX_BYTES : DOCUMENT_MAX_BYTES;
    if (file.size > limit) throw new BadRequestException(`Fayl hajmi ${limit / 1024 / 1024} MB dan oshmasligi kerak.`);

    await mkdir(UPLOAD_DIR, { recursive: true });
    const name = `${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.${found.ext}`;
    await writeFile(join(UPLOAD_DIR, name), file.buffer);
    return { url: `/uploads/${name}`, size: file.size, name: file.originalname };
  }

  /** Almashtirilgan yoki o'chirilgan fayl diskda to'planib qolmasligi uchun. Boshqa URL (data:, http) tegilmaydi. */
  async remove(url: string | null | undefined) {
    if (!url?.startsWith('/uploads/')) return;
    const name = basename(url);
    if (name !== url.slice('/uploads/'.length)) return;
    await unlink(join(UPLOAD_DIR, name)).catch(() => undefined);
  }
}
