import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Cake, CalendarCheck, CalendarOff, ChevronRight, ClipboardCheck, Home, Inbox, ShieldAlert } from "lucide-react";
import { LEAVE_KINDS, getHrDashboard, type DashboardPerson, type HrDashboard } from "../services/hrApi";
import { hrPath } from "../services/subdomains";
import { ErrorNote } from "./studentUi";
import { PageHeader } from "./ui";

const kindLabel = (kind: string) => LEAVE_KINDS.find((k) => k.value === kind)?.label ?? kind;
const shortDate = (value: string) => { const [, m, d] = value.split("-"); return `${d}.${m}`; };
const dayWord = (n: number) => (n === 0 ? "bugun" : n === 1 ? "ertaga" : `${n} kundan keyin`);
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }) : "—");

function Panel({ title, to, children, empty }: { title: string; to?: string; children: ReactNode; empty?: string }) {
  const hasRows = Array.isArray(children) ? children.length > 0 : !!children;
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <header className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        {to && <Link to={to} className="inline-flex items-center gap-0.5 text-xs font-semibold text-green-700 hover:underline">Hammasi<ChevronRight size={14} /></Link>}
      </header>
      {hasRows ? <ul className="divide-y divide-gray-100">{children}</ul> : <p className="py-5 text-center text-sm text-gray-500">{empty ?? "Hozircha hech narsa yo‘q."}</p>}
    </section>
  );
}

const Row = ({ name, note, right }: { name: string; note?: string | null; right?: ReactNode }) => (
  <li className="flex items-center gap-3 py-2.5">
    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-gray-900">{name}</span>{note && <span className="block truncate text-xs text-gray-500">{note}</span>}</span>
    {right && <span className="shrink-0 text-xs font-semibold tabular-nums text-gray-600">{right}</span>}
  </li>
);

/** HR bosh sahifasi: bugungi davomat, kutilayotgan ishlar va yaqin sanalar. */
export default function HrDashboardPage() {
  const [data, setData] = useState<HrDashboard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getHrDashboard().then(setData).catch((err: Error) => setError(err.message)); }, []);

  if (!data) return <div><PageHeader icon={<Home size={20} />} title="Bosh sahifa" /><ErrorNote message={error} />{!error && <p className="py-12 text-center text-sm text-gray-500">Yuklanmoqda…</p>}</div>;

  const s = data.attendance.summary;
  const working = (s.working ?? 0) + (s.done ?? 0);
  const late = s.late ?? 0, absent = s.absent ?? 0, suspicious = s.suspicious ?? 0;
  const tracked = working + late + absent || 1;
  const todo: Array<{ label: string; n: number; to: string; icon: ReactNode }> = [
    { label: "Ta‘til so‘rovlari", n: data.leaves.pending, to: "/leaves", icon: <CalendarOff size={18} /> },
    { label: "Yangi arizalar", n: data.applications.new, to: "/applications", icon: <Inbox size={18} /> },
    { label: "Shubhali davomat", n: suspicious, to: "/attendance", icon: <ShieldAlert size={18} /> },
    { label: "Baholash kutmoqda", n: data.tests.grading, to: "/tests", icon: <ClipboardCheck size={18} /> },
  ];

  return (
    <div>
      <PageHeader icon={<Home size={20} />} title="Bosh sahifa" description={`Bugun, ${shortDate(data.date)} · ${data.employees.total} ta xodim (${data.employees.probation} ta sinovda)`} />
      <ErrorNote message={error} />

      <section className="mb-4 rounded-2xl border border-gray-200 bg-white p-4" aria-label="Bugungi davomat">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-900">Bugungi davomat</h3>
          <Link to={hrPath("/attendance")} className="inline-flex items-center gap-1 text-xs font-semibold text-green-700 hover:underline"><CalendarCheck size={14} />Kunlik ro‘yxat</Link>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-gray-100" role="img" aria-label={`Ishda ${working}, kech qoldi ${late}, kelmadi ${absent}`}>
          <i className="bg-green-700" style={{ width: `${(working / tracked) * 100}%` }} />
          <i className="bg-amber-400" style={{ width: `${(late / tracked) * 100}%` }} />
          <i className="bg-red-400" style={{ width: `${(absent / tracked) * 100}%` }} />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-3 text-sm">
          <div><dt className="flex items-center gap-1.5 text-gray-500"><i className="h-2 w-2 rounded-full bg-green-700" />Ishda</dt><dd className="text-2xl font-semibold tabular-nums text-gray-900">{working}</dd></div>
          <div><dt className="flex items-center gap-1.5 text-gray-500"><i className="h-2 w-2 rounded-full bg-amber-400" />Kech qoldi</dt><dd className="text-2xl font-semibold tabular-nums text-gray-900">{late}</dd></div>
          <div><dt className="flex items-center gap-1.5 text-gray-500"><i className="h-2 w-2 rounded-full bg-red-400" />Kelmadi</dt><dd className="text-2xl font-semibold tabular-nums text-gray-900">{absent}</dd></div>
        </dl>
      </section>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {todo.map((t) => (
          <Link key={t.label} to={hrPath(t.to)} className={`flex items-center gap-3 rounded-2xl border p-3.5 transition-colors ${t.n > 0 ? "border-amber-200 bg-amber-50 hover:bg-amber-100" : "border-gray-200 bg-white hover:bg-gray-50"}`}>
            <span className={t.n > 0 ? "text-amber-700" : "text-gray-400"}>{t.icon}</span>
            <span className="min-w-0"><span className="block text-xl font-semibold tabular-nums text-gray-900">{t.n}</span><span className="block truncate text-xs text-gray-600">{t.label}</span></span>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Kech qolganlar" to={hrPath("/attendance")} empty="Bugun kech qolgan yo‘q.">
          {data.attendance.late.map((p: DashboardPerson) => <Row key={p.employeeId} name={p.fullName} note={[p.positionName, p.filialName].filter(Boolean).join(" · ")} right={`${p.lateMin ?? 0} daq · ${time(p.checkInAt)}`} />)}
        </Panel>
        <Panel title="Kelmaganlar" to={hrPath("/attendance")} empty="Hamma kelgan.">
          {data.attendance.absent.map((p: DashboardPerson) => <Row key={p.employeeId} name={p.fullName} note={[p.positionName, p.filialName].filter(Boolean).join(" · ")} right={p.startTime ? `${p.startTime} dan` : undefined} />)}
        </Panel>
        <Panel title="Sinovdagilar" to={hrPath("/employees")} empty="Sinov muddatidagi xodim yo‘q.">
          {data.probation.map((p) => <Row key={p.employeeId} name={p.fullName} note={p.positionName} right={`${p.paidDays}/${p.days} kun`} />)}
        </Panel>
        <Panel title="Yaqin ta‘tillar (7 kun)" to={hrPath("/leaves")} empty="Yaqin kunlarda ta‘til yo‘q.">
          {data.leaves.upcoming.map((l) => <Row key={l.id} name={l.fullName} note={kindLabel(l.kind)} right={`${shortDate(l.dateFrom)} – ${shortDate(l.dateTo)}`} />)}
        </Panel>
        <Panel title="Tug‘ilgan kunlar" empty="Yaqin 7 kunda tug‘ilgan kun yo‘q.">
          {data.birthdays.map((b) => <Row key={b.employeeId} name={b.fullName} note={`${b.turns} yoshga to‘ladi`} right={<span className="inline-flex items-center gap-1"><Cake size={13} />{dayWord(b.inDays)}</span>} />)}
        </Panel>
        <Panel title="Imtihonlar" to={hrPath("/tests")} empty="Tayinlangan imtihon kutilmayapti.">
          {data.tests.pendingAssignments > 0 ? [<Row key="a" name={`${data.tests.pendingAssignments} ta tayinlangan imtihon topshirilmagan`} note="Xodim Telegram ilovasida topshiradi" />] : []}
        </Panel>
      </div>
    </div>
  );
}
