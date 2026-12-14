import { useMemo, useState } from "react";
import { Banknote, Check, RefreshCw } from "lucide-react";
import { getStaffUsersPage, updateStaffUser, type StaffUser } from "../services/api";
import { FilterSelect, Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { ErrorNote } from "./studentUi";
import { EmptyState, PageHeader, inputClass, money, primaryButton, secondaryButton } from "./ui";
import { ROLE_OPTIONS, roleLabel } from "./staffRoles";
import MoneyInput from '../components/MoneyInput';

const toText = (user: StaffUser) => (user.monthlySalary === null ? "" : String(user.monthlySalary));

/** Oylik maosh belgilash: faqat superadmin. Login va parol "Xodimlar" bo'limida. */
export default function SalariesPage() {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  const search = useDebounced(query.trim());

  const list = usePagedList<StaffUser>(
    (page, pageSize) => getStaffUsersPage({ page, pageSize, q: search, role: roleFilter, active: "true" }),
    [search, roleFilter],
  );
  const { items: users, loading, total, reload } = list;
  const pageSum = useMemo(() => users.reduce((sum, user) => sum + (user.monthlySalary ?? 0), 0), [users]);

  async function save(user: StaffUser) {
    const text = (drafts[user.id] ?? toText(user)).trim();
    const value = text === "" ? null : Number(text);
    if (value !== null && (!Number.isFinite(value) || value < 0)) { setError("Oylik 0 yoki undan katta son bo‘lishi kerak."); return; }
    setBusy(user.id); setError("");
    try {
      await updateStaffUser(user.id, { monthlySalary: value });
      setDrafts((current) => { const next = { ...current }; delete next[user.id]; return next; });
      reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi."); }
    finally { setBusy(null); }
  }

  return (
    <div className="admin-page">
      <PageHeader
        icon={<Banknote size={24} />}
        title="Oyliklar"
        description="Faol xodimlarning oylik maoshini belgilang. Login va parolni “Xodimlar” bo‘limida berasiz."
        actions={<button type="button" className={secondaryButton} onClick={() => reload()}><RefreshCw size={16} />Yangilash</button>}
      />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={query} onChange={setQuery} placeholder="Ism yoki email" label="Xodimlarni qidirish" />
        <FilterSelect label="Rol" value={roleFilter} onChange={setRoleFilter} options={ROLE_OPTIONS} />
        <span className="ml-auto text-sm text-gray-600">Shu sahifadagi jami: <b className="text-gray-900">{money(pageSum)}</b></span>
      </div>
      <ErrorNote message={error} />
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && users.length === 0 ? <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
          : users.length === 0 ? <EmptyState icon={<Banknote size={30} />} title="Xodim topilmadi" text="Qidiruv yoki rol filtrini o‘zgartirib ko‘ring." />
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
                  <div className="flex items-center gap-2">
                    <MoneyInput className={`${inputClass} w-44`} min={0} placeholder="Belgilanmagan" value={text} aria-label={`${user.fullName} oylik maoshi, so‘m`}
                      onChange={(event) => setDrafts((current) => ({ ...current, [user.id]: event.target.value }))} />
                    <span className="text-sm text-gray-500">so‘m</span>
                    <button type="button" className={primaryButton} disabled={!dirty || busy === user.id} onClick={() => void save(user)}>
                      <Check size={16} />{busy === user.id ? "Saqlanmoqda…" : "Saqlash"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>
    </div>
  );
}
