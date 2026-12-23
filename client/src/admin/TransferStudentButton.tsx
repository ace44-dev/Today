import { useEffect, useState, type FormEvent } from "react";
import { ArrowRightLeft } from "lucide-react";
import { getAdminUser } from "../services/auth";
import { getMyFilials } from "../services/filialApi";
import { getStudentTransfers, getTransferTargets, requestStudentTransfer } from "../services/studentTransfersApi";
import { inputClass, primaryButton, secondaryButton } from "./ui";

/**
 * O'quvchini boshqa filialga ko'chirish so'rovi. Faqat bir nechta filial bo'lganda ko'rinadi.
 * Qabul qiluvchi filial menejeri tasdiqlagandan keyin o'quvchi hamma ma'lumoti bilan o'tadi.
 */
export default function TransferStudentButton({ studentId }: { studentId: string }) {
  const role = getAdminUser()?.role;
  const [targets, setTargets] = useState<Array<{ id: number; name: string }>>([]);
  const [pendingTo, setPendingTo] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [toId, setToId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (role !== "manager" && role !== "head_manager" && role !== "superadmin") return;
    // Menejer faqat öz filialidan boşqasiga ko‘çiradi; superadminda o‘quvçi filialini server tekshiradi.
    Promise.all([getTransferTargets(), role === "manager" ? getMyFilials() : Promise.resolve([])])
      .then(([list, mine]) => setTargets(list.filter((item) => !mine.some((own) => own.id === item.id))))
      .catch(() => undefined);
    getStudentTransfers("outgoing")
      .then((list) => setPendingTo(list.find((item) => item.studentId === studentId && item.status === "pending")?.toFilial ?? null))
      .catch(() => undefined);
  }, [role, studentId]);

  if ((role !== "manager" && role !== "superadmin") || targets.length === 0) return null;
  if (pendingTo) return <p className="text-sm text-amber-700" role="status">Ko‘çiriş so‘ralgan: {pendingTo} filialining tasdig‘i kutilmoqda.</p>;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await requestStudentTransfer({ studentId, toFilialId: Number(toId), note: note.trim() || undefined });
      setPendingTo(created.toFilial);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "So‘rov yuborilmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={`${secondaryButton} inline-flex items-center gap-1.5`} onClick={() => setOpen(true)}>
        <ArrowRightLeft className="h-4 w-4" /> Boşqa filialga ko‘çiriş
      </button>
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="Filialga ko‘çiriş">
          <form onSubmit={submit} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-gray-900">Boşqa filialga ko‘çiriş</h3>
            <p className="text-sm text-gray-600">Qabul qiluvçi filial menejeri tasdiqlasa, öquvçi anketasi, natijalari va xaridlari ö‘tadi. Hozirgi guruhlardan çiqariladi. Tölovlar shu filialda qoladi.</p>
            <select className={inputClass} value={toId} onChange={(event) => setToId(event.target.value)} required aria-label="Qaysi filialga">
              <option value="">Filialni tanlang</option>
              {targets.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <input className={inputClass} value={note} onChange={(event) => setNote(event.target.value)} maxLength={300} placeholder="Sabab (ixtiyoriy)" aria-label="Sabab" />
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={secondaryButton} onClick={() => setOpen(false)}>Bekor</button>
              <button type="submit" className={primaryButton} disabled={busy || !toId}>{busy ? "Yuborilmoqda…" : "So‘rov yuborish"}</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
