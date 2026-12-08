import { useMemo, useState, type FormEvent } from "react";
import { Award, Gavel, Paperclip, Plus, RotateCcw } from "lucide-react";
import { getAdminUser } from "../services/auth";
import { formatIsoDate } from "../services/dates";
import { useLegal } from "../legal/useLegal";
import { assetUrl, uploadFile } from "../services/siteApi";
import {
  addAttachment, addNote, BONUS_MIN, BONUS_PERCENT, CATEGORIES, categoryLabel, createCase, failCase, markBonusPaid, OUTCOMES, outcomeLabel,
  removeAttachment, reopenCase, resolveCase, SOURCES, sourceLabel, STATUSES, statusLabel, takeCase,
  type CaseCategory, type CaseOutcome, type CaseSource, type CaseStatus, type LegalCase, type Priority,
} from "../legal/legalStore";
import { Badge, Dialog, EmptyState, inputClass, money, primaryButton, secondaryButton } from "./ui";

const STATUS_STYLE: Record<CaseStatus, string> = {
  new: "bg-red-50 text-red-700",
  in_progress: "bg-amber-50 text-amber-700",
  resolved: "bg-green-50 text-green-800",
  failed: "bg-gray-100 text-gray-700",
};

const monthOf = (iso: string | null) => (iso ?? "").slice(0, 7);

export default function LegalCasesPage() {
  const user = getAdminUser();
  const role = user?.role;
  const isYurist = role === "yurist";
  const isAdmin = role === "superadmin";
  const { cases } = useLegal();
  const [filter, setFilter] = useState<CaseStatus | "all">("all");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<"create" | "resolve" | "fail" | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const visible = useMemo(() => cases.filter((item) => filter === "all" || item.status === filter), [cases, filter]);
  const active = cases.find((item) => item.id === activeId) ?? null;

  const month = new Date().toISOString().slice(0, 7);
  const stats = useMemo(() => {
    const resolved = cases.filter((item) => item.status === "resolved");
    return {
      open: cases.filter((item) => item.status === "new" || item.status === "in_progress").length,
      resolvedMonth: resolved.filter((item) => monthOf(item.resolvedAt) === month).length,
      recovered: resolved.reduce((sum, item) => sum + item.recoveredAmount, 0),
      bonusMonth: resolved.filter((item) => monthOf(item.resolvedAt) === month).reduce((sum, item) => sum + item.bonus, 0),
      bonusUnpaid: resolved.filter((item) => !item.bonusPaidAt).reduce((sum, item) => sum + item.bonus, 0),
    };
  }, [cases, month]);

  const run = async (pending: Promise<{ ok: true } | { ok: false; error: string }>) => {
    const result = await pending;
    setError(result.ok ? "" : result.error);
    return result.ok;
  };

  function submitNote(event: FormEvent) {
    event.preventDefault();
    if (active) void run(addNote(active.id, note)).then((ok) => { if (ok) setNote(""); });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><Gavel size={22} /> Yuridik shikoyatlar</h2>
          <p className="text-sm text-gray-500">Moliya va boshqa bo‘limlardan kelgan shikoyatlar. Hal qilinsa — bonus: undirilgan summaning {BONUS_PERCENT}% (kamida {money(BONUS_MIN)}).</p>
        </div>
        {!isYurist && <button type="button" className={primaryButton} onClick={() => setDialog("create")}><Plus size={16} /> Yangi shikoyat</button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Ochiq shikoyatlar" value={String(stats.open)} />
        <Stat label="Shu oy hal qilingan" value={String(stats.resolvedMonth)} />
        <Stat label="Undirilgan jami" value={money(stats.recovered)} />
        <Stat label={isAdmin ? "To‘lanmagan bonus" : "Shu oy bonusi"} value={money(isAdmin ? stats.bonusUnpaid : stats.bonusMonth)} icon={<Award size={16} />} accent />
      </div>

      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap gap-2">
        {([{ id: "all", label: "Hammasi" }, ...STATUSES] as { id: CaseStatus | "all"; label: string }[]).map((tab) => (
          <button key={tab.id} type="button" onClick={() => setFilter(tab.id)} className={filter === tab.id ? primaryButton : secondaryButton}>
            {tab.label} ({tab.id === "all" ? cases.length : cases.filter((item) => item.status === tab.id).length})
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          {visible.length === 0 ? (
            <EmptyState icon={<Gavel size={34} />} title="Shikoyatlar yo‘q" text={isYurist ? "Moliya bo‘limi shikoyat yuborganda shu yerda ko‘rinadi." : "“Yangi shikoyat” tugmasi yoki Moliya → Qarzdorlar orqali yuboring."} />
          ) : (
            <ul className="divide-y divide-gray-100">
              {visible.map((item) => (
                <li key={item.id}>
                  <button type="button" onClick={() => { setActiveId(item.id); setError(""); }} className={`flex w-full items-start justify-between gap-3 px-5 py-4 text-left hover:bg-gray-50 ${item.id === activeId ? "bg-green-50" : ""}`}>
                    <span>
                      <strong className="block text-gray-900">{item.studentName}{item.priority === "high" && <em className="ml-2 text-xs font-semibold not-italic text-red-600">shoshilinch</em>}</strong>
                      <span className="block text-sm text-gray-600">{item.title}</span>
                      <span className="block text-xs text-gray-500">{sourceLabel(item.source)} · {formatIsoDate(item.createdAt.slice(0, 10))}</span>
                    </span>
                    <span className="grid justify-items-end gap-1">
                      <Badge className={STATUS_STYLE[item.status]}>{statusLabel(item.status)}</Badge>
                      {item.amount > 0 && <span className="whitespace-nowrap text-sm font-semibold text-gray-900">{money(item.amount)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          {!active ? (
            <p className="py-10 text-center text-sm text-gray-500">Shikoyatni tanlang.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{active.title}</h3>
                  <p className="text-sm text-gray-500">{categoryLabel(active.category)} · {sourceLabel(active.source)} · yubordi: {active.createdByName}</p>
                </div>
                <Badge className={STATUS_STYLE[active.status]}>{statusLabel(active.status)}</Badge>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <Info label="O‘quvchi" value={active.studentName} />
                <Info label="Guruh" value={active.groupName || "—"} />
                <Info label="Qarz summasi" value={active.amount ? money(active.amount) : "—"} />
                <Info label="Mas’ul yurist" value={active.assigneeName ?? "—"} />
              </dl>
              {active.description && <p className="rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-700">{active.description}</p>}

              {active.status === "resolved" && (
                <div className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">
                  <strong>{outcomeLabel(active.outcome)}</strong> · undirildi: {money(active.recoveredAmount)}<br />
                  Bonus: <strong>{money(active.bonus)}</strong> {active.bonusPaidAt ? `· to‘landi (${formatIsoDate(active.bonusPaidAt.slice(0, 10))})` : "· to‘lanmagan"}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {active.status === "new" && <button type="button" className={primaryButton} onClick={() => void run(takeCase(active.id))}>Ishga olish</button>}
                {(active.status === "new" || active.status === "in_progress") && (
                  <>
                    <button type="button" className={primaryButton} onClick={() => setDialog("resolve")}>Hal qilindi</button>
                    <button type="button" className={secondaryButton} onClick={() => setDialog("fail")}>Hal bo‘lmadi</button>
                  </>
                )}
                {(active.status === "resolved" || active.status === "failed") && !active.bonusPaidAt && (
                  <button type="button" className={secondaryButton} onClick={() => void run(reopenCase(active.id))}><RotateCcw size={15} /> Qayta ochish</button>
                )}
                {isAdmin && active.status === "resolved" && active.bonus > 0 && !active.bonusPaidAt && (
                  <button type="button" className={secondaryButton} onClick={() => void run(markBonusPaid(active.id))}><Award size={15} /> Bonus to‘landi</button>
                )}
              </div>

              <div>
                <h4 className="mb-2 text-sm font-bold text-gray-900">Hujjatlar</h4>
                {active.attachments.length === 0 ? <p className="text-sm text-gray-500">Hujjat biriktirilmagan.</p> : (
                  <ul className="space-y-1.5">
                    {active.attachments.map((file) => (
                      <li key={file.id} className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2 text-sm">
                        <a href={assetUrl(file.url)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 items-center gap-2 font-semibold text-green-700 hover:underline"><Paperclip size={14} /> <span className="truncate">{file.name || "Hujjat"}</span></a>
                        <span className="shrink-0 text-xs text-gray-500">{file.authorName}</span>
                        {role !== "manager" && <button type="button" onClick={() => void run(removeAttachment(active.id, file.id))} aria-label="Hujjatni o‘chirish" className="text-xs font-semibold text-red-600 hover:underline">O‘chirish</button>}
                      </li>
                    ))}
                  </ul>
                )}
                <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">
                  <Paperclip size={14} /> PDF yoki rasm biriktirish
                  <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => {
                    const file = event.target.files?.[0]; event.target.value = "";
                    if (!file || !active) return;
                    const kind = file.type === "application/pdf" ? "document" : "image";
                    uploadFile(kind, file)
                      .then((uploaded) => run(addAttachment(active.id, uploaded.url, file.name)))
                      .catch((cause) => setError(cause instanceof Error ? cause.message : "Faylni yuklab bo‘lmadi."));
                  }} />
                </label>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-bold text-gray-900">Yozuvlar</h4>
                {active.notes.length === 0 ? <p className="text-sm text-gray-500">Hali yozuv yo‘q.</p> : (
                  <ul className="space-y-2">
                    {active.notes.map((item) => (
                      <li key={item.id} className="rounded-xl border border-gray-100 px-3 py-2 text-sm">
                        <span className="block text-xs text-gray-500">{item.authorName} · {new Date(item.at).toLocaleString("uz-UZ")}</span>
                        {item.text}
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={submitNote} className="mt-3 flex gap-2">
                  <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Qo‘ng‘iroq, kelishuv, hujjat haqida yozing…" aria-label="Yozuv" className={inputClass} />
                  <button type="submit" className={primaryButton}>Qo‘shish</button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {dialog === "create" && <CreateDialog onClose={() => setDialog(null)} />}
      {dialog === "resolve" && active && <ResolveDialog item={active} onClose={() => setDialog(null)} onDone={(input) => { void run(resolveCase(active.id, input)).then((ok) => { if (ok) setDialog(null); }); }} />}
      {dialog === "fail" && active && <FailDialog onClose={() => setDialog(null)} onDone={(reason) => { void run(failCase(active.id, reason)).then((ok) => { if (ok) setDialog(null); }); }} />}
    </div>
  );
}

function Stat({ label, value, icon, accent }: { label: string; value: string; icon?: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${accent ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white"}`}>
      <span className={`flex items-center gap-1 text-xs ${accent ? "text-green-100" : "text-gray-500"}`}>{icon}{label}</span>
      <strong className="mt-1 block text-xl">{value}</strong>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div><dt className="text-xs text-gray-500">{label}</dt><dd className="font-semibold text-gray-900">{value}</dd></div>;
}

function ResolveDialog({ item, onClose, onDone }: { item: LegalCase; onClose: () => void; onDone: (input: { outcome: CaseOutcome; recoveredAmount: number; note: string }) => void }) {
  const [outcome, setOutcome] = useState<CaseOutcome>("paid");
  const [amount, setAmount] = useState(String(item.amount || ""));
  const [note, setNote] = useState("");
  return (
    <Dialog title="Shikoyatni hal qilish" onClose={onClose} onSubmit={(event) => { event.preventDefault(); onDone({ outcome, recoveredAmount: Number(amount) || 0, note }); }}>
      <label className="block text-sm">Natija
        <select className={inputClass} value={outcome} onChange={(event) => setOutcome(event.target.value as CaseOutcome)}>
          {OUTCOMES.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <label className="block text-sm">Undirilgan / kelishilgan summa (so‘m)
        <input type="number" min={0} className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <label className="block text-sm">Izoh
        <textarea className={inputClass} rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <p className="text-xs text-gray-500">Bonus: {money(Math.max(BONUS_MIN, Math.round(((Number(amount) || item.amount) * BONUS_PERCENT) / 100)))}</p>
      <button type="submit" className={primaryButton}>Hal qilindi deb belgilash</button>
    </Dialog>
  );
}

function FailDialog({ onClose, onDone }: { onClose: () => void; onDone: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Dialog title="Hal bo‘lmadi" onClose={onClose} onSubmit={(event) => { event.preventDefault(); onDone(reason); }}>
      <label className="block text-sm">Sababi
        <textarea className={inputClass} rows={3} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      <button type="submit" className={primaryButton}>Saqlash</button>
    </Dialog>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ source: "finance" as CaseSource, category: "debt" as CaseCategory, priority: "normal" as Priority, title: "", description: "", studentName: "", groupName: "", amount: "" });
  const [error, setError] = useState("");
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((current) => ({ ...current, [key]: value }));
  return (
    <Dialog title="Yangi shikoyat" onClose={onClose} wide onSubmit={(event) => {
      event.preventDefault();
      void createCase({ ...form, amount: Number(form.amount) || 0 }).then((result) => {
        if (result.ok) onClose(); else setError(result.error);
      });
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm">Qayerdan
          <select className={inputClass} value={form.source} onChange={(event) => set("source", event.target.value as CaseSource)}>{SOURCES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        </label>
        <label className="block text-sm">Turi
          <select className={inputClass} value={form.category} onChange={(event) => set("category", event.target.value as CaseCategory)}>{CATEGORIES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>
        </label>
        <label className="block text-sm">O‘quvchi
          <input className={inputClass} value={form.studentName} onChange={(event) => set("studentName", event.target.value)} />
        </label>
        <label className="block text-sm">Guruh
          <input className={inputClass} value={form.groupName} onChange={(event) => set("groupName", event.target.value)} />
        </label>
        <label className="block text-sm">Qarz summasi (so‘m)
          <input type="number" min={0} className={inputClass} value={form.amount} onChange={(event) => set("amount", event.target.value)} />
        </label>
        <label className="block text-sm">Muhimlik
          <select className={inputClass} value={form.priority} onChange={(event) => set("priority", event.target.value as Priority)}><option value="normal">Oddiy</option><option value="high">Shoshilinch</option></select>
        </label>
      </div>
      <label className="block text-sm">Sarlavha
        <input className={inputClass} value={form.title} onChange={(event) => set("title", event.target.value)} placeholder="Masalan: 2 oy kurs puli to‘lanmagan" />
      </label>
      <label className="block text-sm">Tafsilot
        <textarea className={inputClass} rows={3} value={form.description} onChange={(event) => set("description", event.target.value)} />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" className={primaryButton}>Yuridik bo‘limga yuborish</button>
    </Dialog>
  );
}
