/**
 * Word, Excel, PowerPoint (OOXML: docx, xlsx, pptx) — ichi ZIP arxiv. Turini kengaytma bo'yicha emas, arxivdagi
 * fayl nomlari bo'yicha aniqlaymiz. Macro (vbaProject.bin) bor fayllar va eski doc/xls/ppt qabul qilinmaydi.
 */
export function sniffOffice(buffer: Buffer): 'docx' | 'xlsx' | 'pptx' | null {
  if (buffer.length < 30 || buffer[0] !== 0x50 || buffer[1] !== 0x4b || buffer[2] !== 0x03 || buffer[3] !== 0x04) return null;
  const text = buffer.toString('latin1');
  if (text.includes('vbaProject.bin')) return null;
  if (text.includes('word/document.xml')) return 'docx';
  if (text.includes('xl/workbook.xml')) return 'xlsx';
  if (text.includes('ppt/presentation.xml')) return 'pptx';
  return null;
}
