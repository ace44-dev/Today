import { useEffect, useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import { assetUrl } from '../services/siteApi';
import { getSittingAnswers, gradeSitting, type SittingAnswerSheet } from '../services/examEventsApi';
import { Dialog, inputClass, primaryButton, secondaryButton } from './ui';

/** Imtihonchi yozma (ochiq) javoblarni o'qib, har biriga ball qo'yadi. */
export default function GradeSittingDialog({ sittingId, studentName, onClose, onSaved }: { sittingId: number; studentName: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [sheet, setSheet] = useState<SittingAnswerSheet | null>(null);
  const [scores, setScores] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getSittingAnswers(sittingId).then(
      (loaded) => {
        if (!active) return;
        setSheet(loaded);
        setScores(Object.fromEntries(loaded.items.map((item) => [item.questionId, item.score === null ? '' : String(item.score)])));
      },
      (cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Javoblarni yuklab bo‘lmadi.'); },
    );
    return () => { active = false; };
  }, [sittingId]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!sheet) return;
    const payload: Record<string, number> = {};
    for (const item of sheet.items) {
      const raw = (scores[item.questionId] ?? '').trim();
      if (raw === '') continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0 || value > item.points) { setError(`Ball 0 dan ${item.points} gacha butun son bo‘lishi kerak.`); return; }
      payload[String(item.questionId)] = value;
    }
    if (Object.keys(payload).length === 0) { setError('Kamida bitta javobga ball qo‘ying.'); return; }
    setSaving(true); setError('');
    try {
      const result = await gradeSitting(sittingId, payload);
      onSaved(`${studentName}: ${result.score} / ${result.maxScore}${result.needsGrading ? ' (hali baholanmagan javoblar bor)' : ''}`);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ballarni saqlab bo‘lmadi.');
      setSaving(false);
    }
  }

  return (
    <Dialog title={`Yozma ish: ${studentName}`} description="Javobni o‘qib, har bir topshiriqqa ball qo‘ying." onClose={onClose} onSubmit={save} wide>
      {!sheet && !error && <p className="exam-grade-note"><LoaderCircle size={16} className="is-spinning" /> Yuklanmoqda…</p>}
      {sheet && sheet.items.length === 0 && <p className="exam-grade-note">Bu imtihonda yozma topshiriq yo‘q.</p>}
      {sheet?.items.map((item, index) => (
        <section key={item.questionId} className="exam-grade-item">
          <header><b>{index + 1}. {item.sectionTitle}</b><small>{item.words} so‘z</small></header>
          <p className="exam-grade-prompt">{item.prompt}</p>
          {item.imageUrl && <img className="exam-grade-figure" src={assetUrl(item.imageUrl)} alt="Topshiriq rasmi" />}
          <div className={`exam-grade-answer${item.answer.trim() ? '' : ' is-empty'}`}>{item.answer.trim() || 'O‘quvchi javob yozmagan.'}</div>
          <label className="exam-grade-score">Ball
            <input className={inputClass} type="number" inputMode="numeric" min={0} max={item.points} step={1} value={scores[item.questionId] ?? ''} onChange={(e) => setScores({ ...scores, [item.questionId]: e.target.value })} aria-label={`${index + 1}-topshiriq balli`} />
            <span>/ {item.points}</span>
          </label>
        </section>
      ))}
      {error && <p className="exam-grade-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      <div className="exam-grade-actions">
        <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>Bekor qilish</button>
        <button type="submit" className={primaryButton} disabled={saving || !sheet || sheet.items.length === 0}>{saving ? 'Saqlanmoqda…' : 'Ballarni saqlash'}</button>
      </div>
    </Dialog>
  );
}
