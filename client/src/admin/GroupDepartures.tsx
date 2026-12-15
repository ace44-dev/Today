import { useEffect, useState, type FormEvent } from "react";
import { DEPARTURE_REASONS, getGroupDepartures, type DepartureReason, type GroupDepartures } from "../services/api";
import { ErrorNote } from "./studentUi";
import { Dialog, inputClass, primaryButton } from "./ui";

const dateText = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

/** O'quvchini guruhdan chiqarish: sabab majburiy, izoh ixtiyoriy. */
export function RemoveMemberDialog({ studentName, groupName, onClose, onConfirm }: {
  studentName: string;
  groupName: string;
  onClose: () => void;
  onConfirm: (input: { reason: DepartureReason; note: string }) => Promise<void>;
}) {
  const [reason, setReason] = useState<DepartureReason | "">("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason) return;
    setSaving(true);
    setError("");
    try {
      await onConfirm({ reason, note: note.trim() });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "O‘quvchini guruhdan chiqarib bo‘lmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Guruhdan chiqarish" description={`${studentName} · ${groupName}`} onClose={onClose} onSubmit={(event) => void submit(event)}>
      <ErrorNote message={error} />
      <fieldset>
        <legend className="mb-2 block text-sm font-semibold text-gray-700">Nega chiqarilyapti?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {DEPARTURE_REASONS.map((item) => (
            <label key={item.value} className={`flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2.5 text-sm transition ${reason === item.value ? "border-green-600 bg-green-50 font-semibold text-green-800" : "border-gray-200 text-gray-700 hover:border-green-400"}`}>
              <input type="radio" name="departure-reason" value={item.value} checked={reason === item.value} onChange={() => setReason(item.value)} className="accent-green-600" />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block text-sm font-semibold text-gray-700">
        Izoh (ixtiyoriy)
        <input className={`${inputClass} mt-1 font-normal`} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Masalan: oyligi yetmayapti, kelasi oy qaytishi mumkin" />
      </label>
      <button type="submit" disabled={saving || !reason} className={`${primaryButton} w-full`}>
        {saving ? "Chiqarilmoqda…" : "Guruhdan chiqarish"}
      </button>
    </Dialog>
  );
}

/** Oxirgi davrda guruhdan chiqarilganlar: sabab bo'yicha sonlar va ro'yxat. */
export function DeparturesDialog({ onClose }: { onClose: () => void }) {
  const [days, setDays] = useState(90);
  const [data, setData] = useState<GroupDepartures | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getGroupDepartures(days)
      .then((result) => { if (alive) { setData(result); setError(""); } })
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Ro‘yxatni yuklab bo‘lmadi."); });
    return () => { alive = false; };
  }, [days]);

  return (
    <Dialog title="Ketgan o‘quvchilar" description="Guruhdan chiqarilganda yozilgan sabablar" onClose={onClose} wide>
      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-600" htmlFor="departures-days">Davr</label>
        <select id="departures-days" className={inputClass} style={{ width: "12rem" }} value={days} onChange={(event) => { setData(null); setDays(Number(event.target.value)); }}>
          <option value={30}>Oxirgi 30 kun</option>
          <option value={90}>Oxirgi 90 kun</option>
          <option value={365}>Oxirgi 1 yil</option>
        </select>
        {data && <strong className="ml-auto shrink-0 whitespace-nowrap text-sm text-gray-700">Jami: {data.total}</strong>}
      </div>
      <ErrorNote message={error} />
      {!data && !error && <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && data.total === 0 && <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Bu davrda guruhdan chiqarilgan o‘quvchi yo‘q.</p>}
      {data && data.total > 0 && (
        <>
          <p className="flex flex-wrap gap-2 text-xs">
            {data.byReason.map((row) => <span key={row.reason} className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">{row.label}: {row.count}</span>)}
          </p>
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-3 py-2">O‘quvchi</th><th className="px-3 py-2">Guruh</th><th className="px-3 py-2">Sabab</th><th className="px-3 py-2">Sana</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.items.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-3 py-2.5 font-semibold text-gray-900">{item.fullName}{item.note && <p className="mt-0.5 text-xs font-normal text-gray-500">{item.note}</p>}</td>
                    <td className="px-3 py-2.5 text-gray-700">{item.groupName}</td>
                    <td className="px-3 py-2.5 text-gray-700">{data.byReason.find((row) => row.reason === item.reason)?.label ?? item.reason}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-gray-500">{dateText(item.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Dialog>
  );
}
