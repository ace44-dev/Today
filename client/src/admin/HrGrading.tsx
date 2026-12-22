import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { getGradingDetail, listGradingQueue, submitGrading, type GradingDetail, type GradingQueueItem } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

/** Baholash kutayotgan testlar ro'yxati (HR "Testlar" tabida ham, imtihonchi sahifasida ham). */
export function GradingList({ queue, onOpen }: { queue: GradingQueueItem[]; onOpen: (id: number) => void }) {
  if (queue.length === 0) return <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">Baholaş kutayotgan yozma javob yöq.</p>;
  return (
    <ul className="space-y-2">
      {queue.map((g) => (
        <li key={g.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white px-4 py-3">
          <span className="min-w-0 flex-1"><span className="block font-semibold text-gray-900">{g.employeeName}</span>
            <span className="block text-sm text-gray-500">{g.paperTitle ?? "Test"} · {g.kind === "probation" ? "Yakuniy" : g.kind === "assigned" ? "Tayinlangan" : "Davriy"} · {g.departmentName ?? "—"}</span></span>
          <Badge className="bg-amber-50 text-amber-700">{g.openCount} ta yozma javob</Badge>
          <button type="button" className={primaryButton} onClick={() => onOpen(g.id)}>Baholaş</button>
        </li>
      ))}
    </ul>
  );
}

/** Imtihonchi uchun alohida sahifa: faqat yozma javoblarni baholash. */
export default function HrGradingPage() {
  const [queue, setQueue] = useState<GradingQueueItem[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [error, setError] = useState("");
  const load = () => listGradingQueue().then((q) => { setQueue(q); setError(""); }).catch((err: Error) => setError(err.message));
  useEffect(() => { void load(); }, []);
  return (
    <div>
      <PageHeader icon={<ClipboardCheck size={20} />} title="Baholaş" description="Xodimlarning yozma javoblarini tekşiring: har javobga Xato, Qisman yoki To‘g‘ri ball qöying." />
      <ErrorNote message={error} />
      {queue && <GradingList queue={queue} onOpen={setOpen} />}
      {open !== null && <GradingDialog id={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); void load(); }} />}
    </div>
  );
}

export function GradingDialog({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [detail, setDetail] = useState<GradingDetail | null>(null);
  const [scores, setScores] = useState<Record<number, number>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { getGradingDetail(id).then(setDetail).catch((err: Error) => setError(err.message)); }, [id]);
  const ready = !!detail && detail.open.every((o) => scores[o.index] !== undefined);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!detail) return; setBusy(true); setError("");
    try { await submitGrading(id, detail.open.map((o) => ({ index: o.index, score: scores[o.index], comment: comments[o.index]?.trim() || undefined }))); onDone(); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };
  const SCORE: Array<[number, string]> = [[0, "Xato"], [0.5, "Qisman"], [1, "To‘g‘ri"]];
  return (
    <Dialog title={detail ? `${detail.employeeName}: yozma javoblar` : "Yozma javoblar"} description={detail?.paperTitle ?? undefined} onClose={onClose} onSubmit={submit}>
      <ErrorNote message={error} />
      {!detail ? <p className="text-sm text-gray-500">Yuklanmoqda…</p> : (
        <div className="space-y-5">
          {detail.open.map((o, n) => (
            <section key={o.index} className="rounded-xl border border-gray-200 p-3">
              <p className="text-sm font-semibold text-gray-900">{n + 1}. {o.text}</p>
              {o.imageUrl && <img src={o.imageUrl} alt="" className="mt-2 max-h-40 rounded-lg border border-gray-200" />}
              <p className="mt-2 whitespace-pre-wrap rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-800">{o.answer ?? <span className="italic text-gray-400">Javob yozilmagan</span>}</p>
              {o.rubric && <p className="mt-2 text-xs text-gray-500"><b>Ko‘rsatma:</b> {o.rubric}</p>}
              <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ball">
                {SCORE.map(([value, label]) => (
                  <button key={value} type="button" role="radio" aria-checked={scores[o.index] === value} onClick={() => setScores((s) => ({ ...s, [o.index]: value }))}
                    className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${scores[o.index] === value ? (value === 1 ? "bg-green-700 text-white" : value === 0 ? "bg-red-600 text-white" : "bg-amber-500 text-white") : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>{label}</button>
                ))}
              </div>
              <input className={`${inputClass} mt-2`} placeholder="Izoh (ixtiyoriy)" maxLength={500} value={comments[o.index] ?? ""} onChange={(e) => setComments((c) => ({ ...c, [o.index]: e.target.value }))} />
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

