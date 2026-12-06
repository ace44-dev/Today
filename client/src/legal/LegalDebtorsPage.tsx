import { useMemo, useState, type FormEvent } from "react";
import { CalendarClock, Phone, Users } from "lucide-react";
import { getAdminUser } from "../services/auth";
import { formatIsoDate } from "../services/dates";
import { Badge, Dialog, EmptyState, inputClass, money, primaryButton, secondaryButton, todayIso } from "../admin/ui";
import { useLegal } from "./useLegal";
import { useCollection } from "./useCollection";
import { categoryLabel, type LegalCase } from "./legalStore";
import {
  addContact, addPromise, channelLabel, CHANNELS, getCollection, isPromiseOverdue, setPromiseStatus, setStage, STAGES, stageLabel,
  type Channel, type Stage,
} from "./collectionStore";

const STAGE_STYLE: Record<Stage, string> = {
  reminder: "bg-gray-100 text-gray-700",
  notice: "bg-amber-50 text-amber-700",
  claim: "bg-orange-50 text-orange-700",
  court: "bg-red-50 text-red-700",
  settled: "bg-green-50 text-green-800",
};

/** Qarzdorlar bilan ish: ochiq shikoyatlar bo'yicha undirish bosqichi, to'lov va'dalari, aloqa tarixi. */
export default function LegalDebtorsPage() {
  const me = getAdminUser()?.fullName ?? "Yurist";
  const { cases } = useLegal();
  const { byCase } = useCollection();
  const [stageFilter, setStageFilter] = useState<Stage | "all" | "overdue">("all");
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel>("call");
  const [result, setResult] = useState("");
  const [promiseDate, setPromiseDate] = useState("");
  const [promiseAmount, setPromiseAmount] = useState("");
  const [error, setError] = useState("");

  const open = useMemo(() => cases.filter((item) => item.status === "new" || item.status === "in_progress"), [cases]);
  const rows = useMemo(() => open.map((item) => {
    const col = byCase[item.id] ?? getCollection(item.id);
    const pending = col.promises.filter((p) => p.status === "pending").sort((a, b) => a.date.localeCompare(b.date));
    return { item, col, nextPromise: pending[0] ?? null, overdue: col.promises.some(isPromiseOverdue), lastContact: col.contacts[0]?.at ?? null };
  }), [open, byCase]);

  const visible = rows.filter(({ item, col, overdue }) => {
    if (stageFilter === "overdue" ? !overdue : stageFilter !== "all" && col.stage !== stageFilter) return false;
    const q = query.trim().toLowerCase();
    return !q || `${item.studentName} ${item.groupName}`.toLowerCase().includes(q);
  });

  const active: LegalCase | null = open.find((item) => item.id === activeId) ?? null;
  const activeCol = active ? (byCase[active.id] ?? getCollection(active.id)) : null;
  const totalDebt = open.reduce((sum, item) => sum + item.amount, 0);

  const run = (res: { ok: true } | { ok: false; error: string }) => { setError(res.ok ? "" : res.error); return res.ok; };

  function submitContact(event: FormEvent) {
    event.preventDefault();
    if (active && run(addContact(active.id, me, channel, result))) setResult("");
  }
  function submitPromise(event: FormEvent) {
    event.preventDefault();
    if (active && run(addPromise(active.id, promiseDate, Number(promiseAmount)))) { setPromiseDate(""); setPromiseAmount(""); }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><Users size={22} /> Qarzdorlar bilan ish</h2>
        <p className="text-sm text-gray-500">Ochiq shikoyatlar bo‘yicha undirish bosqichi, to‘lov va‘dalari va aloqa tarixi. Hal qilish — “Shikoyatlar” bo‘limida.</p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([{ id: "all", label: `Hammasi (${rows.length})` }, ...STAGES.filter((s) => s.id !== "settled").map((s) => ({ id: s.id, label: s.label })), { id: "overdue", label: `Va‘dasi o‘tgan (${rows.filter((r) => r.overdue).length})` }] as { id: Stage | "all" | "overdue"; label: string }[]).map((tab) => (
          <button key={tab.id} type="button" onClick={() => setStageFilter(tab.id)} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${stageFilter === tab.id ? "bg-green-600 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{tab.label}</button>
        ))}
        <input type="search" aria-label="Qarzdorni qidirish" placeholder="Ism yoki guruh" value={query} onChange={(e) => setQuery(e.target.value)} className="ml-auto w-56 rounded-xl border border-gray-200 px-3 py-2 text-sm" />
      </div>
      <p className="text-sm text-gray-600"><strong className="text-red-600">{money(totalDebt)}</strong> umumiy qarz · {open.length} ta qarzdor</p>

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        {visible.length === 0 ? (
          <EmptyState icon={<Users size={34} />} title="Qarzdor topilmadi" text="Ochiq shikoyat yo‘q yoki filtrga mos qarzdor yo‘q." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr><th className="px-5 py-4">O‘quvchi</th><th className="px-5 py-4">Guruh</th><th className="px-5 py-4 text-right">Qarz</th><th className="px-5 py-4">Bosqich</th><th className="px-5 py-4">Keyingi va‘da</th><th className="px-5 py-4">Oxirgi aloqa</th><th className="px-5 py-4" /></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {visible.map(({ item, col, nextPromise, overdue, lastContact }) => (
                <tr key={item.id} className={overdue ? "bg-red-50/40" : ""}>
                  <td className="px-5 py-4 font-semibold text-gray-900">{item.studentName}<small className="block font-normal text-gray-500">{categoryLabel(item.category)}</small></td>
                  <td className="px-5 py-4 text-gray-600">{item.groupName || "—"}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-red-600">{money(item.amount)}</td>
                  <td className="px-5 py-4"><Badge className={STAGE_STYLE[col.stage]}>{stageLabel(col.stage)}</Badge></td>
                  <td className="whitespace-nowrap px-5 py-4">{nextPromise ? <span className={overdue ? "font-semibold text-red-600" : "text-gray-700"}>{formatIsoDate(nextPromise.date)} · {money(nextPromise.amount)}</span> : <span className="text-gray-400">—</span>}</td>
                  <td className="whitespace-nowrap px-5 py-4 text-gray-600">{lastContact ? formatIsoDate(lastContact) : "—"}</td>
                  <td className="px-5 py-4"><button type="button" className={secondaryButton} onClick={() => { setActiveId(item.id); setError(""); }}>Ochish</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {active && activeCol && (
        <Dialog title={active.studentName} wide onClose={() => setActiveId(null)}>
          <p className="text-sm text-gray-600">{active.groupName || "Guruh yo‘q"} · qarz <strong className="text-red-600">{money(active.amount)}</strong> · {active.title}</p>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase text-gray-500">Undirish bosqichi</span>
            <div className="flex flex-wrap gap-2">
              {STAGES.map((s) => (
                <button key={s.id} type="button" onClick={() => run(setStage(active.id, s.id))} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${activeCol.stage === s.id ? "bg-green-600 text-white" : "border border-gray-200 text-gray-700 hover:bg-gray-50"}`}>{s.label}</button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="flex items-center gap-1 text-xs font-semibold uppercase text-gray-500"><CalendarClock size={14} /> To‘lov va‘dalari</span>
            <form onSubmit={submitPromise} className="flex flex-wrap gap-2">
              <input type="date" aria-label="Va‘da sanasi" min={todayIso()} value={promiseDate} onChange={(e) => setPromiseDate(e.target.value)} className={`${inputClass} !w-44`} />
              <input type="number" min={1} aria-label="Va‘da summasi" placeholder="Summa, so‘m" value={promiseAmount} onChange={(e) => setPromiseAmount(e.target.value)} className={`${inputClass} !w-44`} />
              <button type="submit" className={primaryButton}>Va‘da qo‘shish</button>
            </form>
            {activeCol.promises.length === 0 ? <p className="text-sm text-gray-400">Va‘da yo‘q.</p> : (
              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                {activeCol.promises.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span className={isPromiseOverdue(p) ? "font-semibold text-red-600" : "text-gray-800"}>{formatIsoDate(p.date)} · {money(p.amount)}{isPromiseOverdue(p) && " (muddati o‘tdi)"}</span>
                    {p.status === "pending" ? (
                      <span className="flex gap-2">
                        <button type="button" className="rounded-lg border border-green-200 px-2.5 py-1 text-xs font-semibold text-green-700 hover:bg-green-50" onClick={() => run(setPromiseStatus(active.id, p.id, "kept"))}>Bajarildi</button>
                        <button type="button" className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50" onClick={() => run(setPromiseStatus(active.id, p.id, "broken"))}>Bajarilmadi</button>
                      </span>
                    ) : <Badge className={p.status === "kept" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}>{p.status === "kept" ? "Bajarildi" : "Bajarilmadi"}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <span className="flex items-center gap-1 text-xs font-semibold uppercase text-gray-500"><Phone size={14} /> Aloqa tarixi</span>
            <form onSubmit={submitContact} className="flex flex-wrap gap-2">
              <select aria-label="Aloqa turi" value={channel} onChange={(e) => setChannel(e.target.value as Channel)} className={`${inputClass} !w-44`}>
                {CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
              <input aria-label="Aloqa natijasi" placeholder="Natija: nima kelishildi?" value={result} onChange={(e) => setResult(e.target.value)} className={`${inputClass} min-w-48 flex-1`} />
              <button type="submit" className={primaryButton}>Yozish</button>
            </form>
            {activeCol.contacts.length === 0 ? <p className="text-sm text-gray-400">Aloqa yozuvi yo‘q.</p> : (
              <ul className="space-y-2">
                {activeCol.contacts.map((c) => (
                  <li key={c.id} className="rounded-xl bg-gray-50 px-4 py-2.5 text-sm">
                    <span className="text-xs text-gray-500">{channelLabel(c.channel)} · {c.authorName} · {formatIsoDate(c.at)}</span>
                    <p className="text-gray-800">{c.result}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Dialog>
      )}
    </div>
  );
}
