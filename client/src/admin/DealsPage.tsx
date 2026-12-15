import { displayPhone } from "../lib/phone";
import { levelName } from "../qabul/levels";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Handshake, Phone, UsersRound, X } from "lucide-react";
import {
  decideDeal,
  getDealCounts,
  getDealsPage,
  type DealCounts,
  type DealStatus,
  type Student,
} from "../services/api";
import { formatIsoDate } from "../services/dates";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";
import { Pagination, SearchBox } from "./listControls";
import { useDebounced, usePagedList } from "./usePagedList";
import { AssignGroupDialog } from "./StudentsPage";

type Mode = "accountant" | "manager";

const TABS: Record<Mode, { value: DealStatus; label: string }[]> = {
  accountant: [
    { value: "pending", label: "Suhbat kutmoqda" },
    { value: "agreed", label: "Kelishilgan" },
    { value: "declined", label: "Rad etilgan" },
  ],
  manager: [
    { value: "agreed", label: "Guruh kutmoqda" },
    { value: "pending", label: "Suhbat kutmoqda" },
    { value: "declined", label: "Rad etilgan" },
  ],
};

const EMPTY: Record<DealStatus, string> = {
  pending: "Suhbat kutayotgan o‘quvchi yo‘q. Imtihondan o‘tganlar shu yerda paydo bo‘ladi.",
  agreed: "Guruh kutayotgan o‘quvchi yo‘q.",
  declined: "Rad etilgan o‘quvchi yo‘q.",
};

function resultText(student: Student) {
  if (student.testResults.length === 0) return "Natija yo‘q";
  return student.testResults.map((item) => `${item.subject}: ${levelName(item.subject, item.reached_level)} (${item.score}/${item.total})`).join(" · ");
}

/** Imtihondan keyingi bosqich: moliyachi kelishadi, menejer kelishilganlarni guruhga qo'yadi. */
export default function DealsPage({ mode }: { mode: Mode }) {
  const tabs = TABS[mode];
  const [tab, setTab] = useState<DealStatus>(tabs[0].value);
  const [query, setQuery] = useState("");
  const [counts, setCounts] = useState<DealCounts | null>(null);
  const [deciding, setDeciding] = useState<{ student: Student; decision: "agreed" | "declined" } | null>(null);
  const [assigning, setAssigning] = useState<Student | null>(null);
  const search = useDebounced(query.trim());

  const list = usePagedList<Student>(
    (page, pageSize) => getDealsPage({ deal: tab, q: search, page, pageSize }),
    [tab, search],
  );
  const { items, loading, error, total } = list;

  const loadCounts = useCallback(async () => {
    try {
      setCounts(await getDealCounts());
    } catch {
      /* hisoblagichlar ixtiyoriy */
    }
  }, []);
  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  const changed = () => {
    void loadCounts();
    list.reload();
  };

  return (
    <div className="admin-page">
      <PageHeader
        icon={<Handshake size={24} />}
        title={mode === "accountant" ? "Suhbat" : "Guruhga qo‘yish"}
        description={
          mode === "accountant"
            ? "Imtihondan o‘tgan o‘quvchilar bilan kurs narxlari haqida kelishing. Guruhga qo‘yishni menejer bajaradi."
            : "Moliyachi kelishgan o‘quvchilarni guruhga qo‘ying."
        }
      />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="tablist">
          {tabs.map((item) => (
            <button
              key={item.value}
              type="button"
              role="tab"
              aria-selected={tab === item.value}
              onClick={() => setTab(item.value)}
              className={`inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition ${tab === item.value ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}
            >
              {item.label}
              <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${tab === item.value ? "bg-white/20 text-white" : "bg-gray-100 text-gray-600"}`}>{counts?.[item.value] ?? "–"}</span>
            </button>
          ))}
        </div>
        <SearchBox value={query} onChange={setQuery} placeholder="Ism yoki telefon" label="Ism yoki telefon bo‘yicha qidirish" className="min-w-60 md:w-80" />
      </div>
      <ErrorNote message={error} />

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        {loading && items.length === 0 ? (
          <p className="p-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>
        ) : items.length === 0 ? (
          <EmptyState icon={<Handshake size={30} />} title={search ? "Hech narsa topilmadi" : "Ro‘yxat bo‘sh"} text={search ? "Qidiruvni o‘zgartirib ko‘ring." : EMPTY[tab]} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {items.map((student) => (
              <li key={student.id} className="grid gap-3 px-5 py-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-gray-900">{student.fullName}</b>
                    {student.grade && <Badge className="bg-gray-100 text-gray-600">{student.grade}</Badge>}
                    {tab === "agreed" && <Badge className="bg-green-100 text-green-800">Kelishildi</Badge>}
                    {tab === "declined" && <Badge className="bg-red-100 text-red-700">Rad etilgan</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-gray-700">{resultText(student)}</p>
                  {student.courses.length > 0 && <p className="mt-0.5 text-xs text-gray-500">Tanlagan kurslar: {student.courses.join(", ")}</p>}
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1"><Phone size={12} />{displayPhone(student.phone1) || "—"}</span>
                    {student.fatherPhone && <span>Ota: {student.fatherPhone}</span>}
                    {student.motherPhone && <span>Ona: {student.motherPhone}</span>}
                  </p>
                  {tab !== "pending" && (student.dealNote || student.dealByName) && (
                    <p className="mt-1 text-xs text-gray-600">
                      {student.dealByName ? `${student.dealByName}` : "Moliyachi"}
                      {student.dealAt ? `, ${formatIsoDate(student.dealAt.slice(0, 10))}` : ""}
                      {student.dealNote ? `: ${student.dealNote}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {mode === "accountant" && tab !== "agreed" && (
                    <button type="button" className={primaryButton} onClick={() => setDeciding({ student, decision: "agreed" })}><Check size={16} /> Kelishildi</button>
                  )}
                  {mode === "accountant" && tab !== "declined" && (
                    <button type="button" className={secondaryButton} onClick={() => setDeciding({ student, decision: "declined" })}><X size={16} /> Rad etdi</button>
                  )}
                  {mode === "manager" && (
                    <button type="button" className={tab === "agreed" ? primaryButton : secondaryButton} onClick={() => setAssigning(student)}><UsersRound size={16} /> Guruhga qo‘yish</button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <Pagination page={list.page} pageSize={list.pageSize} total={total} onPage={list.setPage} onPageSize={list.setPageSize} disabled={loading} />
      </div>

      {deciding && (
        <DecisionDialog
          student={deciding.student}
          decision={deciding.decision}
          onClose={() => setDeciding(null)}
          onSaved={() => {
            setDeciding(null);
            changed();
          }}
        />
      )}
      {assigning && (
        <AssignGroupDialog
          student={assigning}
          onClose={() => setAssigning(null)}
          onChanged={changed}
        />
      )}
    </div>
  );
}

function DecisionDialog({ student, decision, onClose, onSaved }: { student: Student; decision: "agreed" | "declined"; onClose: () => void; onSaved: () => void }) {
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const declined = decision === "declined";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (declined && note.trim().length < 3) return setError("Rad etish sababini yozing.");
    setSaving(true);
    setError("");
    try {
      await decideDeal(student.id, { decision, note: note.trim() });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Saqlab bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog
      title={declined ? "Rad etish" : "Kelishildi"}
      description={student.fullName}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
    >
      <ErrorNote message={error} />
      <label className="block text-sm font-semibold text-gray-700">
        {declined ? "Sabab (majburiy)" : "Izoh (ixtiyoriy)"}
        <textarea
          className={`${inputClass} mt-1 h-24 py-2`}
          maxLength={300}
          autoFocus
          placeholder={declined ? "Masalan: narx to‘g‘ri kelmadi" : "Masalan: oyiga 600 000 so‘mga kelishildi"}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      {!declined && <p className="text-xs text-gray-500">Menejerga xabar boradi, u o‘quvchini guruhga qo‘yadi.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Bekor qilish</button>
        <button type="submit" className={primaryButton} disabled={saving}>{saving ? "Saqlanmoqda…" : declined ? "Rad etish" : "Kelishildi"}</button>
      </div>
    </Dialog>
  );
}
