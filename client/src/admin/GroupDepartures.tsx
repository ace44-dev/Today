import { useEffect, useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { getUserRole } from "../services/auth";
import {
  createDepartureReason, getDepartureReasons, getGroupDepartures, updateDepartureReason,
  type DepartureReasonItem, type GroupDepartures,
} from "../services/api";
import { ErrorNote } from "./studentUi";
import { StudentHistoryDialog } from "./StudentHistoryDialog";
import { Dialog, inputClass, primaryButton, secondaryButton } from "./ui";

const dateText = (iso: string) => new Date(iso).toLocaleDateString("ru-RU");

/** O'quvchini guruhdan chiqarish: bir yoki bir nechta sabab majburiy (ro'yxatda bo'lmasa shu yerda qo'shiladi), izoh ixtiyoriy. */
export function RemoveMemberDialog({ studentName, groupName, onClose, onConfirm }: {
  studentName: string;
  groupName: string;
  onClose: () => void;
  onConfirm: (input: { reasons: string[]; note: string }) => Promise<void>;
}) {
  const [reasons, setReasons] = useState<DepartureReasonItem[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getDepartureReasons().then((items) => setReasons(items.filter((item) => item.isActive)))
      .catch((cause) => { setReasons([]); setError(cause instanceof Error ? cause.message : "Sabablarni yuklab bölmadi."); });
  }, []);

  const toggle = (key: string) => setPicked((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);

  async function addReason() {
    const label = newLabel.trim();
    if (label.length < 3 || adding) return;
    setAdding(true); setError("");
    try {
      const created = await createDepartureReason(label);
      setReasons((current) => current && !current.some((item) => item.key === created.key) ? [...current, created] : current);
      setPicked((current) => current.includes(created.key) ? current : [...current, created.key]);
      setNewLabel("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sababni qöşib bölmadi.");
    } finally {
      setAdding(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (picked.length === 0) return;
    setSaving(true);
    setError("");
    try {
      await onConfirm({ reasons: picked, note: note.trim() });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Öquvçini guruhdan çiqarib bölmadi.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Guruhdan çiqariş" description={`${studentName} · ${groupName}`} onClose={onClose} onSubmit={(event) => void submit(event)}>
      <ErrorNote message={error} />
      <fieldset>
        <legend className="mb-1 block text-sm font-semibold text-gray-700">Öquvçi (yoki ota-onasi) nega ketyapti?</legend>
        <p className="mb-2 text-xs text-gray-500">Bir neçta sababni belgilaş mumkin. Röyxatda yöq bölsa, pastda yozib qöşing.</p>
        {!reasons && <p className="py-3 text-sm text-gray-500">Yuklanmoqda…</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {reasons?.map((item) => {
            const on = picked.includes(item.key);
            return (
              <label key={item.key} className={`flex cursor-pointer items-center gap-2 rounded-[10px] border px-3 py-2.5 text-sm transition ${on ? "border-green-600 bg-green-50 font-semibold text-green-800" : "border-gray-200 text-gray-700 hover:border-green-500"}`}>
                <input type="checkbox" checked={on} onChange={() => toggle(item.key)} className="accent-green-600" />
                {item.label}
              </label>
            );
          })}
        </div>
        <div className="mt-2 flex gap-2">
          <input className={inputClass} maxLength={120} value={newLabel} onChange={(event) => setNewLabel(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addReason(); } }}
            placeholder="Yangi sabab, masalan: Uyidan uzoq" />
          <button type="button" onClick={() => void addReason()} disabled={adding || newLabel.trim().length < 3} className={`${secondaryButton} shrink-0`}>
            <Plus className="h-4 w-4" />Qöşiş
          </button>
        </div>
      </fieldset>
      <label className="block text-sm font-semibold text-gray-700">
        Izoh (ixtiyoriy)
        <input className={`${inputClass} mt-1 font-normal`} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Masalan: oyligi yetmayapti, kelasi oy qaytişi mumkin" />
      </label>
      <button type="submit" disabled={saving || picked.length === 0} className={`${primaryButton} w-full`}>
        {saving ? "Çiqarilmoqda…" : picked.length === 0 ? "Sababni tanlang" : "Guruhdan çiqariş"}
      </button>
    </Dialog>
  );
}

/** Superadmin: sabablar ro'yxatini tahrirlash (nomini o'zgartirish, yashirish yoki qaytarish). */
function ReasonsManager() {
  const [items, setItems] = useState<DepartureReasonItem[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getDepartureReasons().then(setItems).catch((cause) => setError(cause instanceof Error ? cause.message : "Yuklab bölmadi.")); }, []);
  async function save(key: string, body: { label?: string; isActive?: boolean }) {
    setError("");
    try {
      const row = await updateDepartureReason(key, body);
      setItems((current) => current?.map((item) => item.key === key ? row : item) ?? null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Saqlab bölmadi."); }
  }
  return (
    <details className="rounded-xl border border-gray-100 px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold text-gray-700">Sabablar röyxatini tahrirlaş</summary>
      <ErrorNote message={error} />
      <ul className="mt-2 space-y-2">
        {items?.map((item) => (
          <li key={item.key} className="flex items-center gap-2">
            <input className={`${inputClass} ${item.isActive ? "" : "opacity-50"}`} defaultValue={item.label} maxLength={120}
              onBlur={(event) => { const value = event.target.value.trim(); if (value && value !== item.label) void save(item.key, { label: value }); }} />
            <button type="button" onClick={() => void save(item.key, { isActive: !item.isActive })} className={`${secondaryButton} h-9 shrink-0`}>
              {item.isActive ? "Yaşiriş" : "Qaytariş"}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-gray-500">Yaşirilgan sabab yangi çiqarişda körinmaydi, eski yozuvlarda saqlanadi.</p>
    </details>
  );
}

/** Oxirgi davrda guruhdan chiqarilganlar: sabab bo'yicha sonlar va ro'yxat. */
export function DeparturesDialog({ onClose }: { onClose: () => void }) {
  const [days, setDays] = useState(90);
  const [data, setData] = useState<GroupDepartures | null>(null);
  const [error, setError] = useState("");
  const [historyOf, setHistoryOf] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getGroupDepartures(days)
      .then((result) => { if (alive) { setData(result); setError(""); } })
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Röyxatni yuklab bölmadi."); });
    return () => { alive = false; };
  }, [days]);

  return (
    <Dialog title="Ketgan öquvçilar" description="Guruhdan çiqarilganda yozilgan sabablar" onClose={onClose} wide>
      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-600" htmlFor="departures-days">Davr</label>
        <select id="departures-days" className={inputClass} style={{ width: "12rem" }} value={days} onChange={(event) => { setData(null); setDays(Number(event.target.value)); }}>
          <option value={30}>Oxirgi 30 kun</option>
          <option value={90}>Oxirgi 90 kun</option>
          <option value={365}>Oxirgi 1 yil</option>
        </select>
        {data && <strong className="ml-auto shrink-0 whitespace-nowrap text-sm text-gray-700">Jami: {data.total}</strong>}
      </div>
      {getUserRole() === "superadmin" && <ReasonsManager />}
      <ErrorNote message={error} />
      {!data && !error && <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && data.total === 0 && <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Bu davrda guruhdan çiqarilgan öquvçi yöq.</p>}
      {data && data.total > 0 && (
        <>
          <p className="flex flex-wrap gap-2 text-xs">
            {data.byReason.map((row) => <span key={row.reason} className="rounded-full bg-gray-100 px-2.5 py-1 font-semibold text-gray-700">{row.label}: {row.count}</span>)}
          </p>
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr><th className="px-3 py-2">Öquvçi</th><th className="px-3 py-2">Guruh</th><th className="px-3 py-2">Sabab</th><th className="px-3 py-2">Sana</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.items.map((item) => (
                  <tr key={item.id} className="align-top">
                    <td className="px-3 py-2.5 font-semibold text-gray-900"><button type="button" onClick={() => setHistoryOf(item.studentId)} className="text-left text-indigo-700 underline-offset-2 hover:underline" title="Töliq tarixni körish">{item.fullName}</button>{item.note && <p className="mt-0.5 text-xs font-normal text-gray-500">{item.note}</p>}</td>
                    <td className="px-3 py-2.5 text-gray-700">{item.groupName}</td>
                    <td className="px-3 py-2.5 text-gray-700">{item.reasonLabels?.length ? item.reasonLabels.join(", ") : data.byReason.find((row) => row.reason === item.reason)?.label ?? item.reason}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-gray-500">{dateText(item.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {historyOf && <StudentHistoryDialog studentId={historyOf} onClose={() => setHistoryOf(null)} />}
    </Dialog>
  );
}
