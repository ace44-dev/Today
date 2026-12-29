import { useEffect, useMemo, useState, type ReactNode } from "react";
import { PhoneCall } from "lucide-react";
import DayInput from "../components/DayInput";
import { CHANNEL_LABEL, STATUS_SHORT, STATUS_TONE, getDueToday, getSalesOverview, remindSeller, type DueLead, type FunnelRow, type SalesOverview } from "../services/salesApi";
import { EmptyState, PageHeader, secondaryButton } from "./ui";

const tz = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(d);
const monthStart = (offset: number) => {
  const [y, m] = tz(new Date()).split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + offset, 1));
  return d.toISOString().slice(0, 10);
};
const monthEnd = (offset: number) => {
  const [y, m] = tz(new Date()).split("-").map(Number);
  return new Date(Date.UTC(y, m + offset, 0)).toISOString().slice(0, 10);
};
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)} %` : "—");
const SOURCE: Record<string, string> = { site: "Sayt formasi", campaign: "Reklama havolasi", manual: "Qölda kiritilgan", partner: "Hamkor" };

/** Yoshulli uchun sotuv bo'limi: lid → uchrashuv → markazga keldi → to'ladi, filial, sotuvchi va manba kesimida. */
export default function SalesOverviewPage() {
  const [from, setFrom] = useState(() => monthStart(0));
  const [to, setTo] = useState(() => tz(new Date()));
  const [data, setData] = useState<SalesOverview | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!from || !to) return;
    let alive = true;
    getSalesOverview(from, to)
      .then((next) => { if (alive) { setData(next); setError(""); } })
      .catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, [from, to]);

  const t = data?.totals;
  return (
    <div className="space-y-5">
      <PageHeader icon={<PhoneCall className="h-5 w-5" />} title="Sotuv bölimi"
        description="Saytdan, reklama havolalaridan va qölda kiritilgan lidlar: nechtasiga uçrashuv belgilandi, nechtasi markazga kelib röyxatdan ötdi va nechtasi tölov qildi." />

      <DueCalls />

      <div className="flex flex-wrap items-end gap-2">
        <button type="button" className={secondaryButton} onClick={() => { setFrom(monthStart(0)); setTo(tz(new Date())); }}>Şu oy</button>
        <button type="button" className={secondaryButton} onClick={() => { setFrom(monthStart(-1)); setTo(monthEnd(-1)); }}>Ötgan oy</button>
        <label className="text-xs font-semibold text-gray-500">Davr boşi
          <DayInput value={from} max={to} onChange={setFrom} className="mt-1 block h-10 w-36 rounded-xl border border-gray-200 px-3 text-sm text-gray-900" aria-label="Davr boşi" />
        </label>
        <label className="text-xs font-semibold text-gray-500">Gaça
          <DayInput value={to} min={from} onChange={setTo} className="mt-1 block h-10 w-36 rounded-xl border border-gray-200 px-3 text-sm text-gray-900" aria-label="Davr oxiri" />
        </label>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}

      {t && data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Stat label="Lid tuşdi" value={t.leads} hint={`Bugun: ${t.today}`} />
            <Stat label="Uçrashuv belgilandi" value={t.planned} hint={pct(t.planned, t.leads)} />
            <Stat label="Markazda röyxatdan ötdi" value={t.came} hint={pct(t.came, t.leads)} tone="text-teal-700" />
            <Stat label="Tölov qildi" value={t.paid} hint={pct(t.paid, t.leads)} tone="text-emerald-700" />
            <Stat label="Hozir umumiy bazada" value={t.pool} hint="Hech kim olmagan lidlar" tone={t.pool ? "text-sky-700" : undefined} />
            <Stat label="Rad etdi" value={t.rejected} tone={t.rejected ? "text-rose-700" : undefined} />
          </div>

          {t.leads === 0 ? <EmptyState icon={<PhoneCall className="h-6 w-6" />} title="Şu davrda lid yöq" text="Boşqa davrni tanlang yoki reklama havolasini işga tuşiring." /> : (
            <>
              <Section title="Filiallar böyiça" note="Filial öquvçi röyxatdan ötgan joydan, ötmagan bölsa uçrashuv belgilangan filialdan olinadi.">
                <FunnelTable first="Filial" rows={data.byFilial.map((r) => ({ key: String(r.id ?? "none"), name: r.name, row: r }))} />
              </Section>

              <Section title="Sotuvçilar böyiça">
                <Table head={["Sotuvçi", "Qöng‘iroq qilgan lid", "Uçrashuv", "Röyxatdan ötdi", "Tölov qildi", "Hozir qölida"]}>
                  {data.bySeller.map((s) => (
                    <tr key={s.id} className="border-t border-gray-100">
                      <td className="px-4 py-3"><div className="font-semibold text-gray-900">{s.name}</div><div className="text-xs text-gray-500">{s.filialName ?? "Markaziy"}</div></td>
                      <Num v={s.called} /><Num v={s.planned} /><Num v={s.came} /><Num v={s.paid} strong /><Num v={s.lockedNow} />
                    </tr>
                  ))}
                </Table>
              </Section>

              <Section title="Qayerdan kelgan">
                <FunnelTable first="Manba" rows={data.bySource.map((r) => ({ key: r.source, name: SOURCE[r.source] ?? r.source, row: r }))} />
              </Section>

              {data.byCampaign.length > 0 && (
                <Section title="Reklama havolalari (bloger, video)">
                  <FunnelTable first="Havola" rows={data.byCampaign.map((r) => ({ key: String(r.id), name: `${r.name} · ${CHANNEL_LABEL[r.channel]}`, row: r }))} />
                </Section>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

const dueTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

/** Bugun qöng‘iroq qiliş kerak lidlar sotuvçi böyiça: Yoshulli kimning qöng‘irog‘i qolganini körib, sotuvçiga eslatadi. */
function DueCalls() {
  const [items, setItems] = useState<DueLead[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<number, string>>({});

  useEffect(() => {
    let alive = true;
    getDueToday()
      .then((r) => { if (alive) setItems(r.items); })
      .catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; };
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; id: number | null; name: string; leads: DueLead[] }>();
    for (const lead of items ?? []) {
      const key = String(lead.assigneeId ?? "pool");
      const g = map.get(key) ?? { key, id: lead.assigneeId, name: lead.assigneeName ?? "Egasiz (umumiy baza)", leads: [] };
      g.leads.push(lead);
      map.set(key, g);
    }
    return [...map.values()];
  }, [items]);

  async function remind(id: number) {
    setBusy(id);
    try {
      const r = await remindSeller(id);
      setDone((d) => ({ ...d, [id]: `Eslatildi (${r.count} ta lid)` }));
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Eslatib bölmadi."); }
    finally { setBusy(null); }
  }

  return (
    <Section title="Bugun qöng‘iroq qiliş kerak" note="Qayta qöng‘iroq vaqti bugun yoki avval bölgan lidlar. Qöng‘iroq qilinmaganlar böyicha sotuvçiga eslatma yuboring.">
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {items && items.length === 0 && <p className="rounded-2xl border border-gray-200 bg-white px-4 py-3 text-sm text-emerald-700">Bugun qöng‘iroq qilinmay qolgan lid yöq.</p>}
      {groups.length > 0 && (
        <div className="space-y-2">
          {groups.map((g) => {
            const late = g.leads.filter((l) => l.overdue).length;
            return (
              <div key={g.key} className="rounded-2xl border border-gray-200 bg-white">
                <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <button type="button" onClick={() => setOpen(open === g.key ? null : g.key)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                    <span className="truncate font-semibold text-gray-900">{g.name}</span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">{g.leads.length} ta</span>
                    {late > 0 && <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">{late} ta vaqti ötgan</span>}
                  </button>
                  {g.id !== null && (done[g.id]
                    ? <span className="text-xs font-semibold text-emerald-700">{done[g.id]}</span>
                    : <button type="button" className={secondaryButton} disabled={busy === g.id} onClick={() => void remind(g.id as number)}>{busy === g.id ? "Yuborilmoqda…" : "Eslatish"}</button>)}
                </div>
                {open === g.key && (
                  <div className="overflow-x-auto border-t border-gray-100">
                    <table className="w-full min-w-[640px] text-sm">
                      <thead><tr className="text-left text-xs text-gray-500"><th className="px-4 py-2">Lid</th><th className="px-4 py-2">Telefon</th><th className="px-4 py-2">Holati</th><th className="px-4 py-2">Qöng‘iroq vaqti</th><th className="px-4 py-2">Oxirgi qöng‘iroq</th></tr></thead>
                      <tbody>{g.leads.map((l) => (
                        <tr key={l.id} className="border-t border-gray-100">
                          <td className="px-4 py-2 font-semibold text-gray-900">{l.name}</td>
                          <td className="px-4 py-2 text-gray-700">{l.phone}</td>
                          <td className="px-4 py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_TONE[l.status]}`}>{STATUS_SHORT[l.status]}</span></td>
                          <td className={`px-4 py-2 ${l.overdue ? "font-semibold text-rose-700" : "text-gray-700"}`}>{dueTime(l.callbackAt)}</td>
                          <td className="px-4 py-2 text-gray-500">{l.lastCallAt ? `${dueTime(l.lastCallAt)}${l.lastCallByName ? `, ${l.lastCallByName}` : ""}` : "Hali qöng‘iroq qilinmagan"}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: number; hint?: string; tone?: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${tone ?? "text-gray-900"}`}>{value}</div>
      {hint && <div className="mt-0.5 text-xs text-gray-400">{hint}</div>}
    </div>
  );
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      {note && <p className="text-xs text-gray-500">{note}</p>}
      {children}
    </section>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="text-left text-xs text-gray-500">{head.map((h, i) => <th key={h} className={`px-4 py-3 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const Num = ({ v, strong, extra }: { v: number; strong?: boolean; extra?: string }) => (
  <td className={`px-4 py-3 text-right ${strong ? "font-semibold text-emerald-700" : "text-gray-900"}`}>{v}{extra && <span className="ml-1 text-xs font-normal text-gray-400">{extra}</span>}</td>
);

function FunnelTable({ first, rows }: { first: string; rows: { key: string; name: string; row: FunnelRow }[] }) {
  return (
    <Table head={[first, "Lid", "Uçrashuv", "Röyxatdan ötdi", "Tölov qildi"]}>
      {rows.map(({ key, name, row }) => (
        <tr key={key} className="border-t border-gray-100">
          <td className="px-4 py-3 font-semibold text-gray-900">{name}</td>
          <Num v={row.leads} /><Num v={row.planned} extra={pct(row.planned, row.leads)} />
          <Num v={row.came} extra={pct(row.came, row.leads)} /><Num v={row.paid} strong extra={pct(row.paid, row.leads)} />
        </tr>
      ))}
    </Table>
  );
}
