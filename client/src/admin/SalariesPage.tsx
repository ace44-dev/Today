import { useMemo, useState } from "react";
import { Banknote, Check, RefreshCw } from "lucide-react";
import { getStaffUsersPage, updateStaffUser, type StaffUser } from "../services/api";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";
import { ROLE_OPTIONS, roleLabel } from "./staffRoles";
import MoneyInput from '../components/MoneyInput';
import TeacherPayrollTab from "./TeacherPayrollTab";

const toText = (user: StaffUser) => (user.monthlySalary === null ? "" : String(user.monthlySalary));

/** Oylik maosh belgilash: faqat superadmin. Login va parol "Xodimlar" bo'limida. */
/** Oylik maoşi belgilanmaydigan rollar: superadmin, o'qituvchi (foiz bo'yicha) va support teacher. */
const SALARY_EXCLUDED: readonly string[] = ["superadmin", "teacher", "support_teacher", "publisher", "yurist"];

export default function SalariesPage() {
  const [view, setView] = useState<"staff" | "teachers">("staff");
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<StaffUser>(
    (page, pageSize) => getStaffUsersPage({ page, pageSize, q: search, role: roleFilter, exclude: SALARY_EXCLUDED.join(","), active: "true" }),
    [search, roleFilter],
  );
  const { items: all, loading, total, reload } = list;
  // Server ham shu rollarni chiqarmaydi; bu yerda eski javob qolib ketsa ham ko'rinmasin.
  const users = useMemo(() => all.filter((u) => !SALARY_EXCLUDED.includes(u.role)), [all]);
  const pageSum = useMemo(() => users.reduce((sum, user) => sum + (user.monthlySalary ?? 0), 0), [users]);

  async function save(user: StaffUser) {
    const text = (drafts[user.id] ?? toText(user)).trim();
    const value = text === "" ? null : Number(text);
    if (value !== null && (!Number.isFinite(value) || value < 0)) { setError("Oylik 0 yoki undan katta son bölişi kerak."); return; }
    setBusy(user.id); setError("");
    try {
      await updateStaffUser(user.id, { monthlySalary: value });
      setDrafts((current) => { const next = { ...current }; delete next[user.id]; return next; });
      reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); }
    finally { setBusy(null); }
  }

  return (
    <div className="admin-page">
      <PageHeader
        icon={<Banknote size={24} />}
        title="Oyliklar"
        description={view === "staff" ? "Faol xodimlarning oylik maoşini belgilang. Belgilanmagan xodim «Oylik beriş» röyxatiga çiqmaydi." : "O‘qituvçi oyligi guruhidagi öquvçilar narxining foizi."}
        actions={view === "staff" ? <button type="button" className={secondaryButton} onClick={() => reload()}><RefreshCw size={16} />Yangilaş</button> : undefined}
      />
      <div className="mb-4 flex gap-2" role="tablist">
        {([["staff", "Xodimlar oyligi"], ["teachers", "O‘qituvçilar (foiz)"]] as const).map(([value, label]) => (
          <button key={value} type="button" role="tab" aria-selected={view === value} onClick={() => setView(value)}
            className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${view === value ? "border-green-600 bg-green-600 text-white" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>{label}</button>
        ))}
      </div>
      {view === "teachers" ? <TeacherPayrollTab /> : <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Ism yoki email" label="Xodimlarni qidiriş" />
        <FilterSelect label="Rol" value={roleFilter} onChange={setRoleFilter} options={ROLE_OPTIONS.filter((r) => !SALARY_EXCLUDED.includes(r.value))} />
        <span className="ml-auto text-sm text-gray-600">Şu sahifadagi jami: <b className="text-gray-900">{money(pageSum)}</b></span>
      </div>
      <ErrorNote message={error} />
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && users.length === 0 ? <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
          : users.length === 0 ? <EmptyState icon={<Banknote size={30} />} title="Xodim topilmadi" text="Qidiruv yoki rol filtrini özgartirib köring." />
          : <ul className="divide-y divide-gray-100">
            {users.map((user) => {
              const text = drafts[user.id] ?? toText(user);
              const dirty = text.trim() !== toText(user);
              return (
                <li key={user.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                  <div className="min-w-0">
                    <b className="block text-gray-900">{user.fullName}</b>
                    <span className="text-xs text-gray-500">{roleLabel(user.role)}{user.position ? ` · ${user.position}` : ""}</span>
                  </div>
                  {user.role === "teacher" ? <span className="text-sm text-gray-500">Foiz bö‘yiça: “O‘qituvçilar (foiz)” bölimida</span> : <div className="flex items-center gap-2">
                    <MoneyInput className={`${inputClass} w-44`} min={0} placeholder="Belgilanmagan" value={text} aria-label={`${user.fullName} oylik maoşi, söm`}
                      onChange={(event) => setDrafts((current) => ({ ...current, [user.id]: event.target.value }))} />
                    <span className="text-sm text-gray-500">söm</span>
                    <button type="button" className={primaryButton} disabled={!dirty || busy === user.id} onClick={() => void save(user)}>
                      <Check size={16} />{busy === user.id ? "Saqlanmoqda…" : "Saqlaş"}
                    </button>
                  </div>}
                </li>
              );
            })}
          </ul>}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>
      </>}
    </div>
  );
}
