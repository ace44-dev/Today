import { useEffect, useState, type FormEvent } from 'react';
import { CircleAlert, LoaderCircle, Sparkles } from 'lucide-react';
import { assetUrl } from '../services/siteApi';
import { getSittingAnswers, gradeSitting, suggestSittingGrades, type GradeSuggestion, type SittingAnswerSheet } from '../services/examEventsApi';
import { Dialog, inputClass, primaryButton, secondaryButton } from './ui';
import SpeakingRecordingPlayer from './SpeakingRecordingPlayer';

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
        // Imtihonchi qo'ygan ball ustun; bo'sh bo'lsa fon rejimdagi AI taklifi oldindan to'ldiriladi (saqlanmaydi, tasdiqlash kerak).
        setScores(Object.fromEntries(loaded.items.map((item) => [item.questionId, item.score !== null ? String(item.score) : item.ai?.score != null ? String(item.ai.score) : ''])));
        setSuggestions(Object.fromEntries(loaded.items.filter((item) => item.ai).map((item) => [item.questionId, { questionId: item.questionId, score: item.ai?.score ?? null, comment: item.ai?.comment ?? '' }])));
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
      {sheet?.aiStatus === 'pending' && <p className="exam-grade-note"><LoaderCircle size={16} className="is-spinning" /> AI hali baholamoqda. Birozdan keyin oynani qayta oching yoki «AI taklifi» tugmasini bosing.</p>}
      {sheet?.aiStatus === 'done' && <p className="exam-grade-note"><Sparkles size={14} /> AI baholadi: ballar oldindan to‘ldirilgan. Ko‘rib chiqib tasdiqlang, saqlamaguningizcha yakuniy emas.</p>}
      {sheet?.aiStatus === 'failed' && <p className="exam-grade-note"><CircleAlert size={14} /> AI baholay olmadi. Ballarni qo‘lda qo‘ying yoki «AI taklifi» tugmasini bosing.</p>}
      {sheet && sheet.items.length === 0 &&<p className="exam-grade-note">Bu imtihonda yozma yoki og‘zaki topshiriq yo‘q.</p>}
      {sheet?.items.map((item, index) => (
        <section key={item.questionId} className="exam-grade-item">
          <header><b>{index + 1}. {item.sectionTitle}</b><small>{item.oral ? 'Og‘zaki' : `${item.words} so‘z`}</small></header>
          <p className="exam-grade-prompt">{item.prompt}</p>
          {item.imageUrl && <img className="exam-grade-figure" src={assetUrl(item.imageUrl)} alt="Topşiriq rasmi" />}
          {item.oral && !item.hasRecording
            ? <div className="exam-grade-answer is-oral">Og‘zaki topshiriq: o‘quvchi bilan gaplashib, javobini baholang.</div>
            : item.oral
              ? <div className={`exam-grade-answer${item.transcriptStatus === 'done' && item.answer.trim() ? '' : ' is-empty'}`}>
                {item.transcriptStatus === 'done' ? `Yozuv matni (avtomatik): ${item.answer.trim() || 'ovoz eshitilmadi'}` : item.transcriptStatus === 'failed' ? 'Yozuvni matnga o‘girib bo‘lmadi. «AI taklifi» ni qayta bosing yoki ballni qo‘lda qo‘ying.' : 'Yozuv matnga o‘girilmoqda…'}
              </div>
              : <div className={`exam-grade-answer${item.answer.trim() ? '' : ' is-empty'}`}>{item.answer.trim() || 'O‘quvchi javob yozmagan.'}</div>}
          {item.oral && item.hasRecording && <SpeakingRecordingPlayer sittingId={sittingId} questionId={item.questionId} durationSec={item.durationSec} />}
          {suggestions[item.questionId] && (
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
        <button type="button" className={secondaryButton} onClick={askAi} disabled={saving || suggesting || !sheet || !sheet.items.some((item) => !item.oral || item.hasRecording)} title="AI yozma javoblarga ball taklif qiladi (og‘zaki qismga emas), saqlashni siz tasdiqlaysiz">
          {suggesting ? <><LoaderCircle size={15} className="is-spinning" /> AI baholamoqda…</> : <><Sparkles size={15} /> AI taklifi</>}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose} disabled={saving}>Bekor qiliş</button>
        <button type="submit" className={primaryButton} disabled={saving || !sheet || sheet.items.length === 0}>{saving ? 'Saqlanmoqda…' : 'Ballarni saqlaş'}</button>
      </div>
    </Dialog>
  );
}
