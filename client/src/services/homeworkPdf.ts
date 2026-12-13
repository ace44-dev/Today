import { analyzeHomeworkPdf } from './teacherApi';
import { uploadFile, UPLOAD_LIMIT_MB } from './siteApi';

export type HomeworkPdfResult = {
  /** Yuklangan PDF ning yo'li (dars materiali sifatida biriktiriladi). */
  url: string;
  name: string;
  /** AI tayyorlagan vazifa matni (AI ishlamasa bo'sh). */
  homework: string;
  /** AI nega ishlamagani (PDF baribir biriktirilgan). */
  aiError: string;
};

/**
 * O'qituvchi uyga vazifa PDF ini tanlaydi: u dars materiali sifatida yuklanadi va shu bilan birga AI
 * undan vazifa matnini tayyorlaydi. AI ishlamasa ham PDF biriktirilgan bo'ladi.
 */
export async function attachHomeworkPdf(file: File, topic?: string): Promise<HomeworkPdfResult> {
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error('Faqat PDF fayl tanlang.');
  if (file.size > UPLOAD_LIMIT_MB.document * 1024 * 1024) throw new Error(`Fayl ${UPLOAD_LIMIT_MB.document} MB dan oshmasligi kerak.`);
  const [uploaded, analysis] = await Promise.allSettled([uploadFile('document', file), analyzeHomeworkPdf(file, topic)]);
  if (uploaded.status === 'rejected') throw uploaded.reason instanceof Error ? uploaded.reason : new Error('PDF yuklanmadi.');
  return {
    url: uploaded.value.url,
    name: file.name.slice(0, 200),
    homework: analysis.status === 'fulfilled' ? analysis.value.homework : '',
    aiError: analysis.status === 'rejected' ? (analysis.reason instanceof Error ? analysis.reason.message : 'AI javob bermadi.') : '',
  };
}
