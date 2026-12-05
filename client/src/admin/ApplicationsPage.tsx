import { useCallback, useEffect, useState } from "react";
import { ClipboardList, Download, RefreshCw } from "lucide-react";
import {
  getApplicationsFiltered,
  getApplicationsPage,
  getApplicationStats,
  setApplicationStatus,
  type Application,
  type ApplicationStats,
  type ApplicationStatus,
} from "../services/api";
import { Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { formatDate } from "./studentUi";

const statuses: { value: ApplicationStatus; label: string; badge: string }[] = [
  { value: "new", label: "Yangi", badge: "bg-orange-50 text-orange-700" },
  { value: "contacted", label: "Bog‘lanildi", badge: "bg-blue-50 text-blue-700" },
  { value: "accepted", label: "Qabul qilindi", badge: "bg-green-50 text-green-700" },
  { value: "rejected", label: "Rad etildi", badge: "bg-gray-100 text-gray-600" },
];


function csvCell(value: string) {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value; // Excel formula injection'dan himoya
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportCsv(rows: Application[]) {
  const head = ["ID", "Ism", "Telefon", "Kurs", "Holat", "Vaqt"];
  const lines = rows.map((a) =>
    [
      String(a.id),
      a.fullName,
      a.phone,
      a.courseTitle,
      statuses.find((s) => s.value === a.status)?.label ?? a.status,
      formatDate(a.createdAt),
    ].map(csvCell).join(","),
  );
  const blob = new Blob(["\uFEFF" + [head.map(csvCell).join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `arizalar-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ApplicationsPage() {
  const [actionError, setActionError] = useState("");
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const [query, setQuery] = useState("");
  const [stats, setStats] = useState<ApplicationStats | null>(null);
  const search = useDebounced(query.trim());

  const list = usePagedList<Application>(
    (page, pageSize) => getApplicationsPage({ page, pageSize, q: search, status: filter === "all" ? "" : filter }),
    [search, filter],
  );
  const { items: visible, loading, total } = list;
  const error = actionError || list.error;
  const hasFilters = Boolean(search || filter !== "all");

  const loadStats = useCallback(async () => {
    try {
      setStats(await getApplicationStats());
    } catch {
      /* hisoblagichlar ixtiyoriy */
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const refreshAll = () => {
    list.reload();
    void loadStats();
  };

  async function changeStatus(application: Application, status: ApplicationStatus) {
    setUpdatingId(application.id);
    setActionError("");
    try {
      await setApplicationStatus(application.id, status);
      refreshAll();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Ariza holatini yangilab bo‘lmadi.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function exportFiltered() {
    setActionError("");
    try {
      exportCsv(await getApplicationsFiltered({ q: search, status: filter === "all" ? "" : filter }));
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "CSV tayyorlab bo‘lmadi.");
    }
  }

  const counts: Record<string, number> = { all: stats?.total ?? 0, ...(stats ?? {}) };

  const chips = [{ value: "all" as const, label: "Hammasi" }, ...statuses];

  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon"><ClipboardList size={24} /></span>
        <div><h2>Arizalar</h2><p>Arizalarni ko‘ring, qidiring va holatini yangilang.</p></div>
        <div className="ml-auto flex gap-2">
          <button type="button" disabled={total === 0} onClick={() => void exportFiltered()} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            <Download size={16} /> CSV
          </button>
          <button type="button" onClick={refreshAll} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <RefreshCw size={16} /> Yangilash
          </button>
        </div>
      </div>

      {error && <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              aria-pressed={filter === chip.value}
              onClick={() => setFilter(chip.value)}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${filter === chip.value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-green-50"}`}
            >
              {chip.label} <span className="opacity-70">{counts[chip.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="Ism, telefon yoki kurs" label="Ism, telefon yoki kurs bo‘yicha qidirish" />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && visible.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Arizalar yuklanmoqda…</p>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center">
            <ClipboardList className="mx-auto text-gray-400" size={34} />
            <h3 className="mt-4 font-bold text-gray-900">{!hasFilters ? "Arizalar hozircha yo‘q" : "Hech narsa topilmadi"}</h3>
            <p className="mt-2 text-sm text-gray-500">{!hasFilters ? "Saytdan yuborilgan arizalar shu yerda ko‘rinadi." : "Filtr yoki qidiruvni o‘zgartirib ko‘ring."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-5 py-4">O‘quvchi</th><th className="px-5 py-4">Kurs</th><th className="px-5 py-4">Yuborilgan vaqt</th><th className="px-5 py-4">Holati</th><th className="px-5 py-4">Amal</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {visible.map((application) => {
                  const status = statuses.find((s) => s.value === application.status);
                  return (
                    <tr key={application.id} className="align-top">
                      <td className="px-5 py-4">
                        <strong className="block text-gray-900">{application.fullName}</strong>
                        <a className="mt-1 inline-block text-green-700 hover:underline" href={`tel:${application.phone}`}>{application.phone}</a>
                        {application.message && <p className="mt-2 max-w-xs text-xs leading-5 text-gray-500">{application.message}</p>}
                      </td>
                      <td className="px-5 py-4 text-gray-700">{application.courseTitle}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-600">{formatDate(application.createdAt)}</td>
                      <td className="px-5 py-4"><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${status?.badge ?? "bg-gray-100 text-gray-700"}`}>{status?.label ?? application.status}</span></td>
                      <td className="px-5 py-4">
                        <select aria-label={`${application.fullName} arizasi holati`} disabled={updatingId === application.id} value={application.status} onChange={(event) => void changeStatus(application, event.target.value as ApplicationStatus)} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs outline-none focus:border-green-500 disabled:opacity-50">
                          {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>
    </div>
  );
}
