import { useCallback, useEffect, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Link } from "react-router-dom";
import {
  cancelStudentTransfer, decideStudentTransfer, getStudentTransfers, TRANSFER_STATUS,
  type StudentTransfer,
} from "../services/studentTransfersApi";
import { panelPath } from "../services/subdomains";
import { EmptyState, PageHeader, primaryButton, secondaryButton } from "./ui";

const dateText = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");

/** Filiallar orasida öquvçi ko‘çirişi: kelayotgan so‘rovlarni tasdiqlaş yoki rad etiş, ketayotganlarni körişh. */
export default function TransfersPage() {
  const [tab, setTab] = useState<"incoming" | "outgoing">("incoming");
  const [rows, setRows] = useState<StudentTransfer[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setRows(null);
    try {
      setRows(await getStudentTransfers(tab));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Yuklanmadi.");
      setRows([]);
    }
  }, [tab]);
  useEffect(() => { void load(); }, [load]);

  async function act(row: StudentTransfer, action: "approve" | "reject" | "cancel") {
    const question = action === "approve" ? `${row.studentName} sizning filialingizga ö‘tkazilsinmi?` : action === "reject" ? "So‘rov rad etilsinmi?" : "So‘rov qaytarib olinsinmi?";
    if (!window.confirm(question)) return;
    setBusy(row.id);
    setError("");
    try {
      if (action === "cancel") await cancelStudentTransfer(row.id);
      else await decideStudentTransfer(row.id, action);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Amal bajarilmadi.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader icon={<ArrowRightLeft className="h-5 w-5" />} title="Ko‘çirişlar" description="Öquvçilarni filiallar orasida ko‘çiriş so‘rovlari." />
      <div className="flex gap-2" role="tablist">
        {([["incoming", "Kelayotgan"], ["outgoing", "Yuborilgan"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? primaryButton : secondaryButton} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
      {!rows ? (
        <p className="py-8 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p>
      ) : rows.length === 0 ? (
        <EmptyState icon={<ArrowRightLeft className="h-8 w-8" />} title={tab === "incoming" ? "Kelayotgan so‘rov yöq" : "Yuborilgan so‘rov yöq"} text="Boşqa filialdan öquvçi ko‘çiriş so‘rovi kelganda şu yerda körinadi." />
      ) : (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <Link to={panelPath(`/admin/students/${row.studentId}`)} className="block truncate text-sm font-semibold text-gray-900 hover:text-green-700">{row.studentName}</Link>
                <p className="truncate text-xs text-gray-500">
                  {row.fromFilial} → {row.toFilial} · {dateText(row.createdAt)}{row.requestedBy ? ` · ${row.requestedBy}` : ""}{row.note ? ` · ${row.note}` : ""}
                </p>
              </div>
              <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${TRANSFER_STATUS[row.status].className}`}>{TRANSFER_STATUS[row.status].label}</span>
              {row.status === "pending" && tab === "incoming" && (
                <>
                  <button type="button" className={primaryButton} disabled={busy === row.id} onClick={() => void act(row, "approve")}>Tasdiqlaş</button>
                  <button type="button" className={secondaryButton} disabled={busy === row.id} onClick={() => void act(row, "reject")}>Rad etiş</button>
                </>
              )}
              {row.status === "pending" && tab === "outgoing" && (
                <button type="button" className={secondaryButton} disabled={busy === row.id} onClick={() => void act(row, "cancel")}>Qaytarib olish</button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
