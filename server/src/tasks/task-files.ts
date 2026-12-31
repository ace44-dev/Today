/** Vazifa bosqichiga biriktiriladigan fayllar: faqat `POST /uploads/*` qaytargan o'zimizning fayllar (tashqi havola emas). */
export const TASK_FILE_URL = /^\/uploads\/[a-z0-9]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|webm|pdf|docx|xlsx|pptx)$/;
/** Bitta bosqichga eng ko'pi shuncha fayl. */
export const MAX_STEP_FILES = 10;

export type StepFileKind = 'image' | 'video' | 'pdf' | 'office';
export interface StepFile { url: string; name: string }

const KIND_BY_EXT: Record<string, StepFileKind> = {
  jpg: 'image', png: 'image', webp: 'image', mp4: 'video', webm: 'video', pdf: 'pdf', docx: 'office', xlsx: 'office', pptx: 'office',
};
const DEFAULT_NAME: Record<StepFileKind, string> = { image: 'Rasm', video: 'Video', pdf: 'PDF hujjat', office: 'Hujjat' };

export function stepFileKind(url: string): StepFileKind {
  return KIND_BY_EXT[url.slice(url.lastIndexOf('.') + 1).toLowerCase()] ?? 'office';
}

/** Takrorlarni olib tashlaydi, nomni tozalaydi (bo'sh bo'lsa turi bo'yicha nom beradi) va sonini cheklaydi. */
export function cleanStepFiles(files: StepFile[] | undefined): StepFile[] {
  const seen = new Set<string>();
  const out: StepFile[] = [];
  for (const file of files ?? []) {
    const url = file.url.trim();
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ url, name: file.name.trim().slice(0, 160) || DEFAULT_NAME[stepFileKind(url)] });
    if (out.length === MAX_STEP_FILES) break;
  }
  return out;
}
