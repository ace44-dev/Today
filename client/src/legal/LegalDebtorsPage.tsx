import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarClock, ChevronRight, Phone, Search, Users } from "lucide-react";
import { formatIsoDate } from "../services/dates";
import { money, todayIso } from "../admin/ui";
import { useLegal } from "./useLegal";
import { useCollection } from "./useCollection";
import { categoryLabel, type LegalCase } from "./legalStore";
import {
  addContact, addPromise, channelLabel, CHANNELS, getCollection, isPromiseOverdue, setPromiseStatus, setStage, STAGES, stageLabel,
  type Channel, type Stage,
} from "./collectionStore";
import { LyBadge, LyDrawer, LyEmpty, LyPageHead, type Tone } from "./lyUi";
import MoneyInput from '../components/MoneyInput';
import DayInput from '../components/DayInput';
import { hasText } from '../lib/alphabetFold';

const STAGE_TONE: Record<Stage, Tone> = { reminder: "neutral", notice: "accent", claim: "warn", court: "bad", settled: "ok" };
type Filter = Stage | "all" | "overdue";

/** Qarzdorlar bilan ish: ochiq shikoyatlar bo'yicha undirish bosqichi, to'lov va'dalari, aloqa tarixi. */
export default function LegalDebtorsPage() {
  const { cases } = useLegal();
  const { byCase } = useCollection();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [channel, setChannel] = useState<Channel>("call");
  const [result, setResult] = useState("");
  const [promiseDate, setPromiseDate] = useState("");
  const [promiseAmount, setPromiseAmount] = useState("");
  const [error, setError] = useState("");
  const activeId = params.get("case");

  const open = useMemo(() => cases.filter((item) => item.status === "new" || item.status === "in_progress"), [cases]);
  const rows = useMemo(() => open.map((item) => {
    const col = byCase[item.id] ?? getCollection(item.id);
    const pending = col.promises.filter((p) => p.status === "pending").sort((a, b) => a.date.localeCompare(b.date));
    return { item, col, nextPromise: pending[0] ?? null, overdue: col.promises.some(isPromiseOverdue), lastContact: col.contacts[0]?.at ?? null };
  }), [open, byCase]);

  const visible = rows.filter(({ item, col, overdue }) => {
    if (filter === "overdue" ? !overdue : filter !== "all" && col.stage !== filter) return false;
    const q = query.trim().toLowerCase();
    return !q || hasText(`${item.studentName} ${item.groupName}`, q);
  });

  const active: LegalCase | null = open.find((item) => item.id === activeId) ?? null;
  const activeCol = active ? (byCase[active.id] ?? getCollection(active.id)) : null;
  const visibleDebt = visible.reduce((sum, row) => sum + row.item.amount, 0);
  const tabs: { id: Filter; label: string; count: number; bad?: boolean }[] = [
    { id: "all", label: "Hammasi", count: rows.length },
    ...STAGES.filter((s) => s.id !== "settled").map((s) => ({ id: s.id as Filter, label: s.label, count: rows.filter((r) => r.col.stage === s.id).length })),
    { id: "overdue", label: "Va‘dasi ötgan", count: rows.filter((r) => r.overdue).length, bad: true },
  ];

  const run = async (pending: Promise<{ ok: true } | { ok: false; error: string }>) => { const res = await pending; setError(res.ok ? "" : res.error); return res.ok; };
  const openCase = (id: string) => { setError(""); setParams({ case: id }, { replace: true }); };
  const closeCase = () => { setParams({}, { replace: true }); };

  function submitContact(event: FormEvent) {
    event.preventDefault();
    if (active) void run(addContact(active.id, channel, result)).then((ok) => { if (ok) setResult(""); });
  }
  function submitPromise(event: FormEvent) {
    event.preventDefault();
    if (active) void run(addPromise(active.id, promiseDate, Number(promiseAmount))).then((ok) => { if (ok) { setPromiseDate(""); setPromiseAmount(""); } });
  }

  return (
    <div className="ly-page">
      <LyPageHead icon={<Users size={24} />} title="Qarzdorlar" description="Oçiq şikoyatlar böyiça undiriş bosqiçi, tölov va‘dalari va aloqa tarixi. Işni yopiş — “Şikoyatlar” bölimida." />

      <section className="ly-panel">
        <div className="ly-toolbar">
          <div className="ly-tabs" role="group" aria-label="Bosqiç böyiça filtr">
            {tabs.map((tab) => (
              <button key={tab.id} type="button" aria-pressed={filter === tab.id} className={`ly-tab${tab.bad ? " is-bad" : ""}`} onClick={() => setFilter(tab.id)}>
                {tab.label} <em>{tab.count}</em>
              </button>
            ))}
          </div>
          <label className="ly-search">
            <Search size={16} strokeWidth={1.75} aria-hidden="true" />
            <input type="search" className="ly-input" aria-label="Qarzdorni qidiriş" placeholder="Ism yoki guruh böyiça qidiriş" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>

        {visible.length === 0 ? (
          <LyEmpty icon={<Users size={24} strokeWidth={1.5} />} title="Qarzdor topilmadi" text="Oçiq şikoyat yöq yoki tanlangan filtrga mos qarzdor yöq." />
        ) : (
          <div className="ly-table-wrap">
            <table className="ly-table">
              <thead>
                <tr><th>Öquvçi</th><th className="num">Qarz</th><th>Bosqiç</th><th>Keyingi va‘da</th><th>Oxirgi aloqa</th><th aria-label="Oçiş" /></tr>
              </thead>
              <tbody>
                {visible.map(({ item, col, nextPromise, overdue, lastContact }) => (
                  <tr key={item.id} className={`is-click${overdue ? " is-late" : ""}`} onClick={() => openCase(item.id)}>
                    <td>
                      <div className="ly-who">
                        <span className="ly-avatar" aria-hidden="true">{item.studentName.charAt(0).toUpperCase()}</span>
                        <span>
                          <b>{item.studentName}</b>
                          <small>{item.groupName || "Guruh yöq"} · {categoryLabel(item.category)}</small>
                        </span>
                      </div>
                    </td>
                    <td className="num"><b>{money(item.amount)}</b></td>
                    <td>
                      <LyBadge tone={STAGE_TONE[col.stage]} dot>{stageLabel(col.stage)}</LyBadge>
                      <div className={`ly-track ly-track--${col.stage}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>
                    </td>
                    <td>
                      {nextPromise ? (
                        <>
                          <b className={overdue ? "is-bad" : undefined}>{formatIsoDate(nextPromise.date)}</b>
                          <small>{money(nextPromise.amount)}{overdue && " · muddati ötgan"}</small>
                        </>
                      ) : <span className="is-muted">—</span>}
                    </td>
                    <td>{lastContact ? formatIsoDate(lastContact) : <span className="is-muted">Aloqa yöq</span>}</td>
                    <td>
                      <button type="button" className="ly-icon-btn" aria-label={`${item.studentName} — oçiş`} onClick={(e) => { e.stopPropagation(); openCase(item.id); }}>
                        <ChevronRight size={18} strokeWidth={1.75} className="ly-chev" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="ly-foot">
          <span>{visible.length} ta qarzdor körsatilmoqda</span>
          <span>Umumiy qarz: <b>{money(visibleDebt)}</b></span>
        </div>
      </section>

      {active && activeCol && (
        <LyDrawer title={active.studentName} subtitle={`${active.groupName || "Guruh yöq"} · ${active.title}`} onClose={closeCase}>
          {error && <p role="alert" className="ly-alert">{error}</p>}

          <div className="ly-facts">
            <div className="ly-fact"><small>Qarz summasi</small><b>{money(active.amount)}</b></div>
            <div className="ly-fact"><small>Joriy bosqiç</small><b>{stageLabel(activeCol.stage)}</b></div>
          </div>

          <section className="ly-section">
            <h3>Undiriş bosqiçi</h3>
            <div className="ly-stepper">
              {STAGES.map((s) => (
                <button key={s.id} type="button" aria-pressed={activeCol.stage === s.id} className="ly-step" onClick={() => run(setStage(active.id, s.id))}>{s.label}</button>
              ))}
            </div>
          </section>

          <section className="ly-section">
            <h3><CalendarClock size={16} strokeWidth={1.75} /> Tölov va‘dalari</h3>
            <form onSubmit={submitPromise} className="ly-form">
              <label className="ly-field"><span>Sana</span><DayInput className="ly-input" min={todayIso()} value={promiseDate} onChange={(v) => setPromiseDate(v)} /></label>
              <label className="ly-field"><span>Summa, söm</span><MoneyInput min={1} className="ly-input" placeholder="0" value={promiseAmount} onChange={(e) => setPromiseAmount(e.target.value)} /></label>
              <button type="submit" className="ly-btn ly-btn--primary">Qöşiş</button>
            </form>
            {activeCol.promises.length === 0 ? <p className="ly-none" style={{ padding: 0 }}>Hali va‘da yozilmagan.</p> : (
              <ul className="ly-list">
                {activeCol.promises.map((p) => (
                  <li key={p.id}>
                    <span className={isPromiseOverdue(p) ? "is-bad" : undefined}>{formatIsoDate(p.date)} · {money(p.amount)}{isPromiseOverdue(p) && " · muddati ötgan"}</span>
                    {p.status === "pending" ? (
                      <span className="ly-actions">
                        <button type="button" className="ly-btn ly-btn--sm ly-btn--ok" onClick={() => run(setPromiseStatus(active.id, p.id, "kept"))}>Bajarildi</button>
                        <button type="button" className="ly-btn ly-btn--sm ly-btn--bad" onClick={() => run(setPromiseStatus(active.id, p.id, "broken"))}>Bajarilmadi</button>
                      </span>
                    ) : <LyBadge tone={p.status === "kept" ? "ok" : "bad"}>{p.status === "kept" ? "Bajarildi" : "Bajarilmadi"}</LyBadge>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="ly-section">
            <h3><Phone size={16} strokeWidth={1.75} /> Aloqa tarixi</h3>
            <form onSubmit={submitContact} className="ly-form ly-form--contact">
              <label className="ly-field">
                <span>Aloqa turi</span>
                <select className="ly-select" value={channel} onChange={(e) => setChannel(e.target.value as Channel)}>
                  {CHANNELS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </label>
              <label className="ly-field"><span>Natija</span><input className="ly-input" placeholder="Nima kelişildi?" value={result} onChange={(e) => setResult(e.target.value)} /></label>
              <button type="submit" className="ly-btn ly-btn--primary">Yoziş</button>
            </form>
            {activeCol.contacts.length === 0 ? <p className="ly-none" style={{ padding: 0 }}>Aloqa yozuvi yöq.</p> : (
              <ul className="ly-timeline">
                {activeCol.contacts.map((c) => (
                  <li key={c.id}>
                    <small>{channelLabel(c.channel)} · {c.authorName} · {formatIsoDate(c.at)}</small>
                    <p>{c.result}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </LyDrawer>
      )}
    </div>
  );
}
