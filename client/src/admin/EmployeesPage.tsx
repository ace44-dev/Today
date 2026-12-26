import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { FileSpreadsheet, Timer, UserPlus, UsersRound } from "lucide-react";
import { hrPath } from "../services/subdomains";
import {
  STATUS_OPTIONS,
  getHrStructure,
  listEmployees,
  type EmployeeListItem,
  type EmployeeStats,
  type HrDepartment,
} from "../services/hrApi";
import EmployeeDialog from "./EmployeeDialog";
import ProbationQuickAdd from "./ProbationQuickAdd";
import { STATUS_LABEL, STATUS_STYLE } from "./employeeStatus";
import { SearchBox, FilterSelect } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, EmptyState, PageHeader, money, primaryButton, secondaryButton } from "./ui";
import { useDebounced } from "./usePagedList";

const PAY_SUFFIX = { monthly: "/ oy", daily: "/ kun", hourly: "/ soat" } as const;

const fmtDate = (iso: string | null) => (iso ? iso.split("-").reverse().join(".") : "—");
const initials = (item: EmployeeListItem) => `${item.lastName.charAt(0)}${item.firstName.charAt(0)}`.toUpperCase();

/** HR: xodimlar kartalari ro'yxati. Qo'shish, tahrirlash va Excel'dan yuklash. */
/** `actionsTarget`: ichki ko'rinishda qo'shish tugmalari ota sahifa sarlavhasiga chiqariladi. */
export default function EmployeesPage({ embedded = false, lockStatus, actionsTarget }: { embedded?: boolean; lockStatus?: string; actionsTarget?: HTMLElement | null } = {}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState(lockStatus ?? "");
  const [department, setDepartment] = useState("");
  const [items, setItems] = useState<EmployeeListItem[]>([]);
  const [stats, setStats] = useState<EmployeeStats | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dialog, setDialog] = useState<{ id: number | null } | null>(null);
  const [quick, setQuick] = useState(false);
  const search = useDebounced(query.trim());
  const navigate = useNavigate();

  const loadStructure = useCallback(() => {
    getHrStructure().then(setStructure).catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    listEmployees({ q: search, status, departmentId: department })
      .then((data) => { setItems(data.items); setStats(data.stats); setError(""); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Xodimlar yuklanmadi."))
      .finally(() => setLoading(false));
  }, [search, status, department]);

  useEffect(load, [load]);
  useEffect(loadStructure, [loadStructure]);

  return (
    <div>
      {embedded ? (actionsTarget ? createPortal(
        <>
          <Link to={hrPath("/employees/import")} className={secondaryButton}><FileSpreadsheet size={16} /> Excel’dan yuklaş</Link>
          <button type="button" className={secondaryButton} onClick={() => setDialog({ id: null })}><UserPlus size={16} /> Xodim qöşiş</button>
          <button type="button" className={primaryButton} onClick={() => setQuick(true)}><Timer size={16} /> Sinovdagi xodim</button>
        </>, actionsTarget) : null
      ) : (
        <PageHeader
          icon={<UsersRound size={20} />}
          title="Xodimlar (HR)"
          description="Kadrlar kartasi: şaxsiy va iş ma’lumotlari. Tizimga kirmaydigan xodimlar ham şu yerda."
          actions={(
          <>
            <Link to={hrPath("/employees/import")} className={secondaryButton}><FileSpreadsheet size={16} /> Excel’dan yuklaş</Link>
            <button type="button" className={secondaryButton} onClick={() => setDialog({ id: null })}><UserPlus size={16} /> Xodim qöşiş</button>
            <button type="button" className={primaryButton} onClick={() => setQuick(true)}><Timer size={16} /> Sinovdagi xodim</button>
          </>
          )}
        />
      )}

      {stats && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <Badge className="bg-gray-100 text-gray-700">Jami: {stats.total}</Badge>
          <Badge className={STATUS_STYLE.active}>Faol: {stats.active}</Badge>
          <Badge className={STATUS_STYLE.probation}>Sinovda: {stats.probation - (stats.probationDone ?? 0)}</Badge>
          {(stats.probationDone ?? 0) > 0 && <Badge className={STATUS_STYLE.probation}>Sinov tugagan: {stats.probationDone}</Badge>}
          <Badge className={STATUS_STYLE.leave}>Ta’tilda: {stats.leave}</Badge>
          <Badge className={STATUS_STYLE.dismissed}>Böşatilgan: {stats.dismissed}</Badge>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Ism, telefon yoki PINFL" className="md:w-80" />
        {!lockStatus && <FilterSelect label="Holat" value={status} onChange={setStatus} options={STATUS_OPTIONS} />}
        <FilterSelect label="Bölim" value={department} onChange={setDepartment} options={structure.map((item) => ({ value: String(item.id), label: item.name }))} />
      </div>

      <ErrorNote message={error} />

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        {!loading && items.length === 0 ? (
          <EmptyState icon={<UsersRound size={32} />} title="Xodim topilmadi" text="Yangi xodim qöşing yoki Excel fayldan yuklang." />
        ) : (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-3 py-3">F.I.O</th>
                <th className="px-3 py-3">Filial</th>
                <th className="px-3 py-3">Bölim</th>
                <th className="px-3 py-3">Lavozim</th>
                <th className="px-3 py-3">Telefon</th>
                <th className="px-3 py-3">Tuğilgan sana</th>
                <th className="px-3 py-3 text-right">Iş haqi</th>
                <th className="px-3 py-3">Holat</th>
                <th className="px-3 py-3">Iş boşlagan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={item.id} tabIndex={0} onClick={() => navigate(hrPath(`/employees/${item.id}`))}
                  onKeyDown={(event) => { if (event.key === "Enter") navigate(hrPath(`/employees/${item.id}`)); }}
                  className="cursor-pointer transition hover:bg-green-50/50 focus:bg-green-50/50 focus:outline-none">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-green-100 text-xs font-bold text-green-700">{initials(item)}</span>
                      <span className="font-semibold text-gray-900">{item.fullName}</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-gray-600">{item.filialName ?? "Markaz"}</td>
                  <td className="px-3 py-3 text-gray-600">{item.departmentName ?? "—"}</td>
                  <td className="px-3 py-3 text-gray-600">{item.positionName ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-gray-600">{item.phone ?? "—"}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-gray-600">{fmtDate(item.birthDate)}</td>
                  <td className="whitespace-nowrap px-3 py-3 text-right text-gray-900">
                    {item.payAmount > 0 ? <>{money(item.payAmount)} <span className="text-xs text-gray-400">{PAY_SUFFIX[item.payType]}</span></> : <span className="text-gray-400">—</span>}
                  </td>
                  <td className="px-3 py-3"><Badge className={STATUS_STYLE[item.status]}>{STATUS_LABEL[item.status]}</Badge></td>
                  <td className="whitespace-nowrap px-3 py-3 text-gray-600">{fmtDate(item.hireDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {loading && <p className="p-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      </div>

      {quick && <ProbationQuickAdd structure={structure} onClose={() => setQuick(false)} />}
      {dialog && (
        <EmployeeDialog
          employeeId={dialog.id}
          structure={structure}
          onStructureChange={loadStructure}
          onClose={() => setDialog(null)}
          onChanged={() => { void load(); }}
          onSaved={() => { setDialog(null); load(); loadStructure(); }}
        />
      )}
    </div>
  );
}
