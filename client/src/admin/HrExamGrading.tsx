import { useEffect, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { getExamGradingSheet, getExamRecording, gradeExam, suggestExamGrades, type ExamGradingItem, type ExamGradingQueueItem, type ExamGradingSheet } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

/** Fan imtihonlari: yozma va og'zaki qismi baholanishini kutayotgan urinishlar. */
export function ExamGradingList({ queue, onOpen }: { queue: ExamGradingQueueItem[]; onOpen: (id: number) => void }) {
  if (queue.length === 0) return null;
  return (
    <section className="mt-5">
      <h2 className="mb-2 text-sm font-semibold text-gray-700">Oylik fan imtihonlari</h2>
      <ul className="space-y-2">
        {queue.map((g) => (
          <li key={g.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3">
            <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900">{g.employeeName}</span>
              <span className="block text-sm text-gray-500">{g.title} · {g.subject} · {g.submittedAt.slice(0, 10)}</span></span>
            <Badge className="bg-amber-50 text-amber-700">Avtomatik: {g.score} / {g.maxScore}</Badge>
            <button type="button" className={primaryButton} onClick={() => onOpen(g.id)}>Baholaş</button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Recording({ attemptId, questionId }: { attemptId: number; questionId: number }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const current = useRef("");
  useEffect(() => {
    let alive = true;
    getExamRecording(attemptId, questionId).then((blob) => { if (!alive) return; current.current = URL.createObjectURL(blob); setUrl(current.current); }).catch((err: Error) => alive && setError(err.message));
    return () => { alive = false; if (current.current) URL.revokeObjectURL(current.current); };
  }, [attemptId, questionId]);
  if (error) return <p className="mt-2 text-sm text-red-600">{error}</p>;
  return url ? <audio className="mt-2 w-full" controls src={url} preload="metadata" /> : <p className="mt-2 text-sm text-gray-500">Yozuv yuklanmoqda…</p>;
}

export function ExamGradingDialog({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [sheet, setSheet] = useState<ExamGradingSheet | null>(null);
  const [scores, setScores] = useState<Record<number, number>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    getExamGradingSheet(id).then((s) => { setSheet(s); setScores(Object.fromEntries(s.items.filter((i) => i.score !== null).map((i) => [i.questionId, i.score as number]))); }).catch((err: Error) => setError(err.message));
  }, [id]);
  const ready = !!sheet && sheet.items.every((i) => scores[i.questionId] !== undefined);
  const hasWritten = !!sheet && sheet.items.some((i) => !i.oral && i.answer.trim() !== "");
  const clamp = (item: ExamGradingItem, value: number) => Math.max(0, Math.min(item.points, Math.round(value)));
  const ask = async () => {
    setAsking(true); setError("");
    try {
      const { suggestions } = await suggestExamGrades(id);
      setScores((prev) => { const next = { ...prev }; for (const s of suggestions) if (s.score !== null && next[s.questionId] === undefined) next[s.questionId] = s.score; return next; });
      setComments((prev) => { const next = { ...prev }; for (const s of suggestions) if (s.comment) next[s.questionId] = s.comment; return next; });
      if (suggestions.length === 0) setError("AI baholaydigan yozma javob topilmadi.");
    } catch (err) { setError((err as Error).message); } finally { setAsking(false); }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!sheet) return; setBusy(true); setError("");
    try { await gradeExam(id, Object.fromEntries(sheet.items.map((i) => [String(i.questionId), scores[i.questionId]]))); onDone(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <Dialog title={sheet ? `${sheet.fullName}: ${sheet.title}` : "Imtihonni baholaş"} description={sheet ? `Avtomatik qism: ${sheet.score} / ${sheet.maxScore} ball` : undefined} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      {!sheet ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : (
        <div className="space-y-5">
          {hasWritten && <button type="button" className={secondaryButton} disabled={asking} onClick={() => void ask()}><Sparkles size={15} />{asking ? "AI o‘ylamoqda…" : "AI ball taklif qilsin"}</button>}
          {sheet.items.map((item, n) => (
            <section key={item.questionId} className="rounded-xl border border-gray-200 p-3">
              <p className="text-xs font-semibold text-gray-500">{item.sectionTitle}{item.oral ? " · og‘zaki" : " · yozma"} · {item.points} ball</p>
              <p className="mt-1 text-sm font-semibold text-gray-900">{n + 1}. {item.prompt}</p>
              {item.imageUrl && <img src={item.imageUrl} alt="" className="mt-2 max-h-40 rounded-lg border border-gray-200" />}
              {item.oral
                ? (item.hasRecording ? <Recording attemptId={id} questionId={item.questionId} /> : <p className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-sm italic text-gray-400">Ovoz yozuvi yuborilmagan</p>)
                : <p className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-800">{item.answer || <span className="italic text-gray-400">Javob yozilmagan</span>}{item.words > 0 && <span className="mt-1 block text-xs text-gray-400">{item.words} so‘z</span>}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <label className="text-sm font-semibold text-gray-700" htmlFor={`score-${item.questionId}`}>Ball (0–{item.points})</label>
                <input id={`score-${item.questionId}`} type="number" min={0} max={item.points} step={1} className={`${inputClass} w-24`} value={scores[item.questionId] ?? ""}
                  onChange={(e) => { const raw = e.target.value; setScores((s) => { const next = { ...s }; if (raw === "") delete next[item.questionId]; else next[item.questionId] = clamp(item, Number(raw)); return next; }); }} />
              </div>
              {comments[item.questionId] && <p className="mt-2 text-xs text-gray-500"><b>AI izohi:</b> {comments[item.questionId]}</p>}
            </section>
          ))}
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Yopiş</button>
        <button type="submit" className={primaryButton} disabled={busy || !ready}>{busy ? "Saqlanmoqda…" : "Natijani yakunlaş"}</button>
      </div>
    </Dialog>
  );
}
