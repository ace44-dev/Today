import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, MessageSquareWarning, RefreshCw, Send } from "lucide-react";
import { getAbsentStudents, getAttendanceGroups, getAttendancePage, sendAbsenceNotices, type AbsenceNoticeReport, type AbsentStudent } from "../services/attendanceApi";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { ErrorNote } from "./studentUi";
import { useDebounced, usePagedList } from "./usePagedList";
import { Badge, EmptyState, inputClass, PageHeader, primaryButton, secondaryButton, daysAgoIso, todayIso } from "./ui";

type Tab = "report" | "absent";

const rateStyle = (rate: number | null) =>
  rate === null ? "bg-gray-100 text-gray-600" : rate >= 90 ? "bg-green-100 text-green-700" : rate >= 75 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700";

function Report({ groups }: { groups: Array<{ id: number; name: string }> }) {
  const [from, setFrom] = useState(daysAgoIso(29));
  const [to, setTo] = useState(todayIso());
  const [groupId, setGroupId] = useState("");
  const [query, setQuery] = useState("");
  const search = useDebounced(query.trim());
  const list = usePagedList<Awaited<ReturnType<typeof getAttendancePage>>["items"][number], { summary: Awaited<ReturnType<typeof getAttendancePage>>["summary"] }>(
    (page, pageSize) => getAttendancePage({ page, pageSize, from, to, groupId, q: search }),
    [from, to, groupId, search],
  );
  const summary = list.data?.summary;
  const cards: Array<[string, string | number, string]> = [
    ["O‘quvchilar", summary?.students ?? "—", "text-gray-900"],
    ["Jurnalga yozilgan darslar", summary?.lessons ?? "—", "text-gray-900"],
    ["Kelmaganlar", summary?.absent ?? "—", summary?.absent ? "text-red-600" : "text-gray-900"],
    ["O‘rtacha davomat", summary?.rate == null ? "—" : `${summary.rate}%`, "text-green-700"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <span>Dan</span>
          <input type="date" className={`${inputClass} w-auto`} value={from} max={to} onChange={(event) => setFrom(event.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <span>Gacha</span>
          <input type="date" className={`${inputClass} w-auto`} value={to} min={from} onChange={(event) => setTo(event.target.value)} />
        </label>
        <FilterSelect label="Guruh" value={groupId} onChange={setGroupId} options={groups.map((group) => ({ value: String(group.id), label: group.name }))} />
        <SearchBox value={query} onChange={setQuery} placeholder="O‘quvchi ismi" />
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cards.map(([label, value, color]) => (
          <div key={label} className="rounded-2xl border border-gray-200 bg-white p-4">
            <p className="text-xs font-semibold text-gray-500">{label}</p>
            <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>
      {list.error && <ErrorNote message={list.error} />}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {list.items.length === 0 && !list.loading ? (
          <EmptyState icon={<CalendarCheck size={40} />} title="Ma’lumot topilmadi" text="Tanlangan davr va filtrlar bo‘yicha o‘quvchi yo‘q." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">O‘quvchi</th>
                  <th className="px-3 py-3">Guruh</th>
                  <th className="px-3 py-3">Darslar</th>
                  <th className="px-3 py-3">Keldi</th>
                  <th className="px-3 py-3">Kechikdi</th>
                  <th className="px-3 py-3">Kelmadi</th>
                  <th className="px-5 py-3">Davomat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {list.items.map((row) => (
                  <tr key={row.id}>
                    <td className="px-5 py-3"><strong className="block text-gray-900">{row.fullName}</strong><span className="text-xs text-gray-500">{row.grade}</span></td>
                    <td className="px-3 py-3">{row.groupName}</td>
                    <td className="px-3 py-3">{row.lessons}</td>
                    <td className="px-3 py-3 text-green-700">{row.present}</td>
                    <td className="px-3 py-3 text-amber-700">{row.late}</td>
                    <td className={`px-3 py-3 ${row.absent ? "font-semibold text-red-600" : ""}`}>{row.absent}</td>
                    <td className="px-5 py-3"><Badge className={rateStyle(row.rate)}>{row.rate === null ? "Dars yo‘q" : `${row.rate}%`}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={list.total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={list.loading} />
      </div>
    </div>
  );
}

function Absent({ groups }: { groups: Array<{ id: number; name: string }> }) {
  const [date, setDate] = useState(todayIso());
  const [groupId, setGroupId] = useState("");
  const [rows, setRows] = useState<AbsentStudent[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<AbsenceNoticeReport | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getAbsentStudents({ date, groupId });
      setRows(data);
      setSelected(new Set(data.filter((row) => row.canNotify && !row.notified).map((row) => row.id)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, [date, groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function send() {
    setSending(true);
    setError("");
    try {
      setResult(await sendAbsenceNotices(date, [...selected]));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Xabarni yuborib bo‘lmadi.");
    } finally {
      setSending(false);
    }
  }

  const toggle = (id: number) => setSelected((current) => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" aria-label="Sana" className={`${inputClass} w-auto`} value={date} max={todayIso()} onChange={(event) => { setResult(null); setDate(event.target.value); }} />
        <FilterSelect label="Guruh" value={groupId} onChange={setGroupId} options={groups.map((group) => ({ value: String(group.id), label: group.name }))} />
        <button type="button" className={secondaryButton} onClick={() => void load()} aria-label="Yangilash"><RefreshCw size={16} /></button>
        <button type="button" className={`${primaryButton} ml-auto`} disabled={sending || selected.size === 0} onClick={() => void send()}>
          <Send size={16} /> {sending ? "Yuborilmoqda…" : `Ota-onaga xabar yuborish (${selected.size})`}
        </button>
      </div>
      {error && <ErrorNote message={error} />}
      {result && (
        <div role="status" className={`rounded-xl px-4 py-3 text-sm ${result.summary.failed > 0 ? "bg-red-50 text-red-700" : "bg-green-50 text-green-800"}`}>
          {result.delivers ? `Yuborildi: ${result.summary.sent}` : `SMS provayder sozlanmagan, xabarlar faqat jurnalga yozildi: ${result.summary.logged}`}
          {result.summary.failed > 0 && ` · xato: ${result.summary.failed}`}
          {result.summary.skipped > 0 && ` · o‘tkazib yuborildi: ${result.summary.skipped} (telefon yo‘q yoki yuborilgan)`}
        </div>
      )}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {rows.length === 0 && !loading ? (
          <EmptyState icon={<MessageSquareWarning size={40} />} title="Kelmaganlar yo‘q" text="Shu kuni jurnalda kelmagan deb belgilangan o‘quvchi topilmadi." />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr><th className="w-12 px-5 py-3" /><th className="px-3 py-3">O‘quvchi</th><th className="px-3 py-3">Guruh</th><th className="px-3 py-3">Izoh</th><th className="px-5 py-3">Xabar</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-5 py-3">
                    <input type="checkbox" aria-label={`${row.fullName} ni tanlash`} disabled={!row.canNotify || row.notified} checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
                  </td>
                  <td className="px-3 py-3 font-semibold text-gray-900">{row.fullName}</td>
                  <td className="px-3 py-3">{row.groupName}</td>
                  <td className="px-3 py-3 text-gray-600">{row.note || "—"}</td>
                  <td className="px-5 py-3">
                    {row.notified ? <Badge className="bg-green-100 text-green-700">Yuborilgan</Badge> : row.canNotify ? <Badge className="bg-gray-100 text-gray-700">Yuborilmagan</Badge> : <Badge className="bg-amber-100 text-amber-800">Telefon yo‘q</Badge>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default function AttendancePage() {
  const [tab, setTab] = useState<Tab>("report");
  const [groups, setGroups] = useState<Array<{ id: number; name: string }>>([]);

  useEffect(() => {
    getAttendanceGroups().then(setGroups).catch(() => undefined);
  }, []);

  const tabClass = (value: Tab) =>
    `inline-flex h-10 items-center rounded-[10px] border px-4 text-sm font-semibold transition ${tab === value ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:border-green-500 hover:bg-green-50"}`;

  return (
    <div className="space-y-6">
      <PageHeader icon={<CalendarCheck size={24} />} title="Davomat" description="O‘qituvchilar jurnalidagi davomat: hisobot va kelmaganlarning ota-onasiga xabar." />
      <div className="flex gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "report"} className={tabClass("report")} onClick={() => setTab("report")}>Hisobot</button>
        <button type="button" role="tab" aria-selected={tab === "absent"} className={tabClass("absent")} onClick={() => setTab("absent")}>Kelmaganlar (kun)</button>
      </div>
      {tab === "report" ? <Report groups={groups} /> : <Absent groups={groups} />}
    </div>
  );
}
