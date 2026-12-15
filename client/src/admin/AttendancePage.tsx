import { useCallback, useEffect, useState } from "react";
import { CalendarCheck, Phone, RefreshCw, UserX } from "lucide-react";
import { getAbsenceStreaks, getAttendanceGroups, getAttendancePage, type AbsenceStreak } from "../services/attendanceApi";
import AttendanceToday from "./AttendanceToday";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { ErrorNote } from "./studentUi";
import { useDebounced, usePagedList } from "./usePagedList";
import { Badge, EmptyState, inputClass, PageHeader, secondaryButton, daysAgoIso, todayIso } from "./ui";

type Tab = "today" | "streaks" | "report";

const dayText = (iso: string) => iso.split("-").reverse().join(".");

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

/** Ketma-ket bir necha dars kelmagan o'quvchilar: menejer ular bilan bog'lanib, sababini aniqlaydi. */
function Streaks({ groups, min, onMin, rows, loading, error, reload }: {
  groups: Array<{ id: number; name: string }>;
  min: number;
  onMin: (value: number) => void;
  rows: AbsenceStreak[];
  loading: boolean;
  error: string;
  reload: () => void;
}) {
  const [groupId, setGroupId] = useState("");
  const shown = groupId ? rows.filter((row) => String(row.groupId) === groupId) : rows;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-sm text-gray-600" htmlFor="streak-min">Kamida</label>
        <select id="streak-min" className={inputClass} style={{ width: "13rem" }} value={min} onChange={(event) => onMin(Number(event.target.value))}>
          {[2, 3, 4, 5, 6].map((value) => <option key={value} value={value}>{value} dars ketma-ket</option>)}
        </select>
        <FilterSelect label="Guruh" value={groupId} onChange={setGroupId} options={groups.map((group) => ({ value: String(group.id), label: group.name }))} />
        <button type="button" className={secondaryButton} onClick={reload} aria-label="Yangilash"><RefreshCw size={16} /></button>
      </div>
      {error && <ErrorNote message={error} />}
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {shown.length === 0 && !loading ? (
          <EmptyState icon={<UserX size={40} />} title="Ketma-ket kelmayotganlar yo‘q" text={`${min} va undan ko‘p dars ketma-ket kelmagan o‘quvchi topilmadi. Faqat davomat olingan darslar hisobga olinadi.`} />
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-500">
              <tr><th className="px-5 py-3">O‘quvchi</th><th className="px-3 py-3">Guruh</th><th className="px-3 py-3">Kelmagan</th><th className="px-3 py-3">Oxirgi kelgan</th><th className="px-5 py-3">Bog‘lanish</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {shown.map((row) => (
                <tr key={row.id}>
                  <td className="px-5 py-3 font-semibold text-gray-900">{row.fullName}</td>
                  <td className="px-3 py-3">{row.groupName}</td>
                  <td className="px-3 py-3">
                    <Badge className={row.streak >= 4 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800"}>{row.streak} dars</Badge>
                    <span className="ml-2 text-xs text-gray-500">{dayText(row.since)} dan</span>
                  </td>
                  <td className="px-3 py-3 text-gray-600">{row.lastAttended ? dayText(row.lastAttended) : "Hali kelmagan"}</td>
                  <td className="px-5 py-3">
                    {row.phones.length === 0 ? <span className="text-gray-400">Telefon yo‘q</span> : (
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        {row.phones.map((phone) => <a key={phone} href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="inline-flex items-center gap-1 font-medium text-green-700 hover:underline"><Phone size={13} />{phone}</a>)}
                      </div>
                    )}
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
  const [tab, setTab] = useState<Tab>("today");
  const [groups, setGroups] = useState<Array<{ id: number; name: string }>>([]);
  const [min, setMin] = useState(3);
  const [streaks, setStreaks] = useState<AbsenceStreak[]>([]);
  const [streaksLoading, setStreaksLoading] = useState(true);
  const [streaksError, setStreaksError] = useState("");

  useEffect(() => {
    getAttendanceGroups().then(setGroups).catch(() => undefined);
  }, []);

  const loadStreaks = useCallback(async () => {
    setStreaksLoading(true);
    setStreaksError("");
    try {
      setStreaks(await getAbsenceStreaks({ min }));
    } catch (cause) {
      setStreaksError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi.");
    } finally {
      setStreaksLoading(false);
    }
  }, [min]);

  useEffect(() => {
    void loadStreaks();
  }, [loadStreaks]);

  const tabClass = (value: Tab) =>
    `inline-flex h-10 items-center rounded-[10px] border px-4 text-sm font-semibold transition ${tab === value ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:border-green-500 hover:bg-green-50"}`;

  return (
    <div className="space-y-6">
      <PageHeader icon={<CalendarCheck size={24} />} title="Davomat" description="Bugungi darslar, davomat olinmaganlari va kelmagan o‘quvchilar." />
      <div className="flex flex-wrap gap-2" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "today"} className={tabClass("today")} onClick={() => setTab("today")}>Bugun</button>
        <button type="button" role="tab" aria-selected={tab === "streaks"} className={tabClass("streaks")} onClick={() => setTab("streaks")}>
          Ketma-ket kelmayotganlar{streaks.length > 0 && <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${tab === "streaks" ? "bg-white/25" : "bg-red-100 text-red-700"}`}>{streaks.length}</span>}
        </button>
        <button type="button" role="tab" aria-selected={tab === "report"} className={tabClass("report")} onClick={() => setTab("report")}>Hisobot</button>
      </div>
      {tab === "today" ? <AttendanceToday /> : tab === "streaks" ? <Streaks groups={groups} min={min} onMin={setMin} rows={streaks} loading={streaksLoading} error={streaksError} reload={() => void loadStreaks()} /> : <Report groups={groups} />}
    </div>
  );
}
