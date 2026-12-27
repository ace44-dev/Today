import { useRef, useState } from 'react';
import { Download, Eye, FileDown, Upload } from 'lucide-react';
import { adminApi } from '../services/adminApi';
import { downloadQuestionTemplate, openCheckSheet, type ToolQuestion } from './questionFiles';
import { secondaryButton } from '../admin/ui';
import { SAMPLE_PDF_URL } from './questionFormat';

type ImportResult = { questions: ToolQuestion[]; skipped: number; source: 'ai' | 'excel'; needsReview: number };

/**
 * Test kiritiladigan joydagi tugmalar: Namuna PDF (yozish qoidasi), Namuna Excel (fanga mos), Yuklash (Excel/PDF/Word/TXT), Tekshirish (çop etiş).
 * `limit` berilsa, yuklangan savollar shu songacha kesiladi.
 */
export default function QuestionFileTools({ subject, title, questions, onImport, showTemplate = true, limit }: {
  subject?: string; title: string; questions: ToolQuestion[];
  onImport: (added: ToolQuestion[], note: string) => void; showTemplate?: boolean; limit?: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const downloadTemplate = async () => {
    setError('');
    try { await downloadQuestionTemplate(subject); } catch (e) { setError((e as Error).message); }
  };

  const upload = async (file: File) => {
    setBusy(true); setError('');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await adminApi<ImportResult>('/tests/files/import', { method: 'POST', body });
      let added = res.questions;
      const notes: string[] = [`${added.length} ta savol qöşildi`];
      if (limit !== undefined) {
        // Bo'sh savol qatorlari yuklashda tashlanadi, shuning uchun chegaraga kirmaydi.
        const room = Math.max(0, limit - questions.filter((q) => q.text.trim()).length);
        if (added.length > room) { notes.push(`${added.length - room} tasi sigmadi (eng köpi ${limit} ta)`); added = added.slice(0, room); notes[0] = `${added.length} ta savol qöşildi`; }
      }
      if (res.skipped) notes.push(`${res.skipped} ta qator ötkazib yuborildi`);
      const review = added.filter((q) => q.needsReview).length;
      if (review) notes.push(`${review} tasini tekşirib çiqing`);
      onImport(added, notes.join(', ') + '.');
    } catch (e) { setError((e as Error).message); } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const openCheck = () => setError(openCheckSheet(title, questions) ?? '');

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showTemplate && <a href={SAMPLE_PDF_URL} download className={secondaryButton}><FileDown size={15} />Namuna PDF</a>}
      {showTemplate && <button type="button" className={secondaryButton} onClick={() => void downloadTemplate()}><Download size={15} />Namuna Excel</button>}
      <button type="button" className={secondaryButton} disabled={busy || (limit !== undefined && questions.length >= limit)} onClick={() => fileRef.current?.click()}>
        <Upload size={15} />{busy ? 'Yuklanmoqda…' : 'Yuklaş'}
      </button>
      <button type="button" className={secondaryButton} disabled={!questions.some((q) => q.text.trim())} onClick={openCheck}><Eye size={15} />Tekşiriş</button>
      <input ref={fileRef} type="file" hidden accept=".pdf,.docx,.txt,.xlsx,.csv"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
      {error && <span className="text-sm text-red-600">{error}</span>}
    </div>
  );
}
