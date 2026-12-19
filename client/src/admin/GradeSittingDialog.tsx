import { useEffect, useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle, Sparkles } from 'lucide-react';
import { assetUrl } from '../services/siteApi';
import { getSittingAnswers, gradeSitting, suggestSittingGrades, type GradeSuggestion, type SittingAnswerSheet } from '../services/examEventsApi';
import { Dialog, inputClass, primaryButton, secondaryButton } from './ui';

/** Imtihonchi yozma (ochiq) javoblarni o'qib, har biriga ball qo'yadi. */
export default function GradeSittingDialog({ sittingId, studentName, onClose, onSaved }: { sittingId: number; studentName: string; onClose: () => void; onSaved: (message: string) => void }) {
  const [sheet, setSheet] = useState<SittingAnswerSheet | null>(null);
  const [scores, setScores] = useState<Record<number, string>>({});
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestions, setSuggestions] = useState<Record<number, GradeSuggestion>>({});

  useEffect(() => {
    let active = true;
    getSittingAnswers(sittingId).then(
      (loaded) => {
        if (!active) return;
        setSheet(loaded);
        setScores(Object.fromEntries(loaded.items.map((item) => [item.questionId, item.score === null ? '' : String(item.score)])));
      },
      (cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Javoblarni yuklab bölmadi.'); },
    );
    return () => { active = false; };
  }, [sittingId]);

  /** AI har bir javobga ball taklif qiladi: ballar maydonga yoziladi, lekin saqlanmaydi; imtihonchi o'zgartirishi mumkin. */
  async function askAi() {
    setSuggesting(true); setError('');
    try {
      const { suggestions: list } = await suggestSittingGrades(sittingId);
      setSuggestions(Object.fromEntries(list.map((item) => [item.questionId, item])));
      setScores((current) => {
        const next = { ...current };
        for (const item of list) if (item.score !== null) next[item.questionId] = String(item.score);
        return next;
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'AI taklifini olib bölmadi.');
    } finally {
      setSuggesting(false);
    }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!sheet) return;
    const payload: Record<string, number> = {};
    for (const item of sheet.items) {
      const raw = (scores[item.questionId] ?? '').trim();
      if (raw === '') continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0 || value > item.points) { setError(`Ball 0 dan ${item.points} gaça butun son bölişi kerak.`); return; }
      payload[String(item.questionId)] = value;
    }
    if (Object.keys(payload).length === 0) { setError('Kamida bitta javobga ball qöying.'); return; }
    setSaving(true); setError('');
    try {
      const result = await gradeSitting(sittingId, payload);
      onSaved(`${studentName}: ${result.score} / ${result.maxScore}${result.needsGrading ? ' (hali baholanmagan javoblar bor)' : ''}`);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Ballarni saqlab bölmadi.');
      setSaving(false);
    }
  }

  return (
    <Dialog title={`Baholash: ${studentName}`} description="Yozma javobni o‘qib, og‘zaki qismni o‘quvchi bilan gaplashib, har bir topshiriqqa ball qo‘ying." onClose={onClose} onSubmit={save} wide>
      {!sheet && !error && <p className="exam-grade-note"><LoaderCircle size={16} className="is-spinning" /> Yuklanmoqda…</p>}
      {sheet && sheet.items.length === 0 && <p className="exam-grade-note">Bu imtihonda yozma yoki og‘zaki topshiriq yo‘q.</p>}
      {sheet?.items.map((item, index) => (
        <section key={item.questionId} className="exam-grade-item">
          <header><b>{index + 1}. {item.sectionTitle}</b><small>{item.oral ? 'Og‘zaki' : `${item.words} so‘z`}</small></header>
          <p className="exam-grade-prompt">{item.prompt}</p>
          {item.imageUrl && <img className="exam-grade-figure" src={assetUrl(item.imageUrl)} alt="Topşiriq rasmi" />}
          {item.oral
            ? <div className="exam-grade-answer is-oral">Og‘zaki topshiriq: o‘quvchi bilan gaplashib, javobini baholang.</div>
            : <div className={`exam-grade-answer${item.answer.trim() ? '' : ' is-empty'}`}>{item.answer.trim() || 'O‘quvchi javob yozmagan.'}</div>}
          {!item.oral && suggestions[item.questionId] && (
            <p className="exam-grade-note"><Sparkles size={14} /> AI taklifi: {suggestions[item.questionId].score === null ? 'baholay olmadi' : `${suggestions[item.questionId].score} / ${item.points}`}{suggestions[item.questionId].comment ? `. ${suggestions[item.questionId].comment}` : ''}</p>
          )}
          <label className="exam-grade-score">Ball
            <input className={inputClass} type="number" inputMode="numeric" min={0} max={item.points} step={1} value={scores[item.questionId] ?? ''} onChange={(e) => setScores({ ...scores, [item.questionId]: e.target.value })} aria-label={`${index + 1}-topşiriq balli`} />
            <span>/ {item.points}</span>
          </label>
        </section>
      ))}
      {error && <p className="exam-grade-error" role="alert"><CircleAlert size={15} /> {error}</p>}
      <div className="exam-grade-actions">
        <button type="button" className={secondaryButton} onClick={askAi} disabled={saving || suggesting || !sheet || !sheet.items.some((item) => !item.oral)} title="AI yozma javoblarga ball taklif qiladi (og‘zaki qismga emas), saqlashni siz tasdiqlaysiz">
          {suggesting ? <><LoaderCircle size={15} className="is-spinning" /> AI baholamoqda…</> : <><Sparkles size={15} /> AI taklifi</>}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving || !sheet || sheet.items.length === 0}>{saving ? 'Saqlanmoqda…' : 'Ballarni saqlaş'}</button>
      </div>
    </Dialog>
  );
}
