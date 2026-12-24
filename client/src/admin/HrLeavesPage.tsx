import { useCallback, useEffect, useState } from "react";
import { CalendarOff, Check, X } from "lucide-react";
import { decideLeave, LEAVE_KINDS, listLeaves, type HrLeave, type LeaveStatus } from "../services/hrApi";
import { ErrorNote } from "./studentUi";
import { Badge, PageHeader } from "./ui";

const STATUS: Record<LeaveStatus, { label: string; badge: string }> = {
  pending: { label: "HR qarorini kutmoqda", badge: "bg-amber-50 text-amber-700" },
  approved: { label: "Tasdiqlangan", badge: "bg-green-50 text-green-700" },
  rejected: { label: "Rad etilgan", badge: "bg-red-50 text-red-700" },
  cancelled: { label: "Bekor qilingan", badge: "bg-gray-100 text-gray-600" },
};
const FILTERS: Array<{ id: "" | LeaveStatus; label: string }> = [
  { id: "pending", label: "Qaror kutilmoqda" }, { id: "approved", label: "Tasdiqlangan" }, { id: "rejected", label: "Rad etilgan" }, { id: "", label: "Hammasi" },
];
const kindLabel = (kind: string) => LEAVE_KINDS.find((k) => k.value === kind)?.label ?? kind;
const isTimeKind = (kind: string) => kind === "early_leave" || kind === "late_arrival";
const MANAGER: Record<string, { label: string; badge: string }> = {
  pending: { label: "Menejer hali körmagan", badge: "bg-gray-100 text-gray-600" },
  approved: { label: "Menejer tasdiqladi", badge: "bg-blue-50 text-blue-700" },
  rejected: { label: "Menejer rad etdi", badge: "bg-red-50 text-red-700" },
};
const fmt = (date: string) => date.split("-").reverse().join(".");

/** HR: xodimlarning ta'til so'rovlari. Tasdiqlangan kunlar davomatda "ta'tilda" bo'ladi va haq to'lanadigan turlar oylikdan ushlanmaydi. */
export default function HrLeavesPage({ manager = false }: { manager?: boolean }) {
  const [items, setItems] = useState<HrLeave[]>([]);
  const [counts, setCounts] = useState<Partial<Record<LeaveStatus, number>>>({});
  const [status, setStatus] = useState<"" | LeaveStatus>("pending");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await listLeaves({ status: status || undefined });
      setItems(data.items); setCounts(data.counts); setError("");
    } catch (err) { setError((err as Error).message); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const decide = async (id: number, decision: "approved" | "rejected") => {
    setBusy(id);
    try { await decideLeave(id, { decision }); await load(); } catch (err) { setError((err as Error).message); } finally { setBusy(null); }
  };

  return (
    <div>
      <PageHeader icon={<CalendarOff size={20} />} title={manager ? "Xodim ruxsatlari" : "Ta‘til va ruxsatlar"}
        description={manager
          ? "Filialingiz xodimlari Telegram orqali ta‘til yoki ruxsat (erta ketiş, kech keliş) söraydi. Siz birinçi qarorni berasiz, yakuniy qaror HR’da: HR rad etsa sizning tasdig‘ingiz bekor bo‘ladi."
          : "Xodimlar Telegram ilovasidan ta‘til yoki ruxsat söraydi. Avval filial menejeri, keyin siz yakuniy qaror berasiz. Ruxsat bilan erta ketgan yoki kech kelgan vaqt uçun asosiy jarima olinmaydi."} />
      <ErrorNote message={error} />
      <div className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-2xl border border-gray-200 bg-white p-1">
        {FILTERS.map((f) => (
          <button key={f.id || "all"} type="button" onClick={() => setStatus(f.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${status === f.id ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"}`}>
            {f.label}{f.id && <span className="ml-1.5 opacity-60">{counts[f.id] ?? 0}</span>}
          </button>
        ))}
      </div>
      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-gray-200 px-4 py-12 text-center text-sm text-gray-500">
          {status === "pending" ? "Kutilayotgan so‘rov yöq." : "Bu bo‘limda so‘rov yöq."}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-gray-200 bg-white px-4 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-gray-900">{l.fullName}</span>
                <span className="block text-sm text-gray-500">
                  {isTimeKind(l.kind)
                    ? `${kindLabel(l.kind)} · ${fmt(l.dateFrom)}, soat ${l.timeAt ?? "—"}`
                    : `${kindLabel(l.kind)} · ${fmt(l.dateFrom)} – ${fmt(l.dateTo)} (${l.days} kun)`}{l.filialName ? ` · ${l.filialName}` : ""}
                </span>
                {l.reason && <span className="mt-0.5 block text-sm text-gray-600">«{l.reason}»</span>}
                {l.managerStatus && l.managerStatus !== "pending" && (
                  <span className="mt-0.5 block text-xs text-gray-500">{MANAGER[l.managerStatus].label}{l.managerName ? `: ${l.managerName}` : ""}{l.managerNote ? ` · «${l.managerNote}»` : ""}</span>
                )}
              </span>
              {l.managerStatus && l.status === "pending" && <Badge className={MANAGER[l.managerStatus].badge}>{MANAGER[l.managerStatus].label}</Badge>}
              <Badge className={STATUS[l.status].badge}>{STATUS[l.status].label}</Badge>
              {l.status === "pending" && (!manager || (l.managerStatus ?? "pending") === "pending") && (
                <span className="flex gap-2">
                  <button type="button" disabled={busy === l.id} onClick={() => void decide(l.id, "approved")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gray-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-gray-700 disabled:opacity-50"><Check size={15} />{manager ? "Tasdiqlaş (HR’ga)" : "Yakuniy tasdiqlaş"}</button>
                  <button type="button" disabled={busy === l.id} onClick={() => void decide(l.id, "rejected")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"><X size={15} />Rad etiş</button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
