import { BadRequestException, HttpException, UnprocessableEntityException } from '@nestjs/common';
import { extractText, getDocumentProxy } from 'unpdf';

export const PDF_MAX_BYTES = 20 * 1024 * 1024;

/**
 * PDF dan sahifalar bo'yicha matnni ajratadi (rasm/skaner PDF larda matn bo'lmaydi: `noTextMessage` bilan rad etiladi).
 * Sahifalar soni `maxPages` dan oshsa yoki fayl buzilgan bo'lsa 400 qaytaradi.
 */
export async function readPdfPages(buffer: Buffer, opts: { maxPages: number; noTextMessage: string }): Promise<string[]> {
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new BadRequestException('Faqat PDF fayl yuklash mumkin.');
  let pages: string[];
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    if (pdf.numPages > opts.maxPages) throw new BadRequestException(`PDF ${opts.maxPages} sahifadan oshmasligi kerak (hozir ${pdf.numPages}).`);
    const result = await extractText(pdf, { mergePages: false });
    pages = (Array.isArray(result.text) ? result.text : [result.text]).map((page) => page.replace(/[ \t]+/g, ' ').trim());
  } catch (cause) {
    if (cause instanceof HttpException) throw cause;
    throw new BadRequestException('PDF ni o‘qib bo‘lmadi (fayl buzilgan yoki parol bilan himoyalangan).');
  }
  const chars = pages.reduce((sum, page) => sum + page.length, 0);
  if (chars < 40 * pages.length) throw new UnprocessableEntityException(opts.noTextMessage);
  return pages;
}
