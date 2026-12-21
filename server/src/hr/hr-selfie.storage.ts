import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BadRequestException } from '@nestjs/common';
import { RECORDINGS_DIR } from '../exam-events/speaking-recordings.service.js';

/** Selfilar ommaviy `/uploads` papkasida emas, yopiq papkada saqlanadi; faqat HR ko'rish endpointi orqali beriladi. */
const DIR = join(RECORDINGS_DIR, 'hr-selfies');
export const SELFIE_MAX_BYTES = 3 * 1024 * 1024;
const SAFE_NAME = /^[0-9a-f-]{36}\.jpg$/;

export function isJpeg(buffer: Buffer): boolean {
  return buffer.length > 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
}

export async function saveSelfie(buffer: Buffer | undefined): Promise<string | null> {
  if (!buffer?.length) return null;
  if (buffer.length > SELFIE_MAX_BYTES) throw new BadRequestException('Selfi hajmi 3 MB dan oşmasligi kerak');
  if (!isJpeg(buffer)) throw new BadRequestException('Selfi JPEG rasm bölişi kerak');
  await mkdir(DIR, { recursive: true });
  const name = `${randomUUID()}.jpg`;
  await writeFile(join(DIR, name), buffer);
  return name;
}

export async function removeSelfie(name: string | null): Promise<void> {
  if (name && SAFE_NAME.test(name)) await unlink(join(DIR, name)).catch(() => undefined);
}

export async function readSelfie(name: string): Promise<Buffer | null> {
  if (!SAFE_NAME.test(name)) return null;
  return readFile(join(DIR, name)).catch(() => null);
}
