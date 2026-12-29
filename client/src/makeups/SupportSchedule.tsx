import { useEffect, useState } from "react";
import { DoorOpen, Video } from "lucide-react";
import DayInput from "../components/DayInput";
import { inputClass, todayIso } from "../admin/ui";
import { getCabins, type CabinBoard, type Makeup, type MakeupSchedule } from "./makeupsApi";
import { HOURS, hh } from "./supportHours";

const day = (value: string) => value.slice(0, 10).split("-").reverse().join(".");

/** Ro'yxatda: qachon, qayerda va o'quvchi javobi. */
export function ScheduleLine({ item }: { item: Makeup }) {
  if (!item.scheduledDate) return null;
  const where = item.online ? "Onlayn" : item.roomName ?? "";
  const answer = item.confirmStatus === "yes" ? { text: "Boraman dedi", cls: "text-green-700" }
    : item.confirmStatus === "no" ? { text: "Bora olmaydi", cls: "text-red-700" }
    : item.confirmStatus === "pending" ? { text: "Javob kutilmoqda", cls: "text-amber-700" } : null;
  return (
    <div className="mt-1 text-xs text-gray-500">
      {day(item.scheduledDate)}{item.scheduledHour !== null ? `, ${hh(item.scheduledHour)}` : ""}{where ? ` · ${where}` : ""}
      {answer && <span className={`block font-semibold ${answer.cls}`}>{answer.text}</span>}
    </div>
  );
}

/**
 * Kun, soat va joy: kabina (5 o'quvchigacha, bo'sh joy soni ko'rinadi) yoki onlayn (Telegram/Zoom havolasi).
 * `value` ichidagi kun bo'sh bo'lsa, vaqt belgilanmaydi (keyinroq belgilanadi).
 */
export function ScheduleFields({ value, onChange, current }: { value: MakeupSchedule; onChange: (next: MakeupSchedule) => void; current?: Makeup }) {
  const [board, setBoard] = useState<CabinBoard | null>(null);
  const date = value.scheduledDate ?? "";
  useEffect(() => {
    if (!date) return;
    let live = true;
    getCabins(date).then((b) => live && setBoard(b)).catch(() => live && setBoard(null));
    return () => { live = false; };
  }, [date]);
  const set = (patch: Partial<MakeupSchedule>) => onChange({ ...value, ...patch });
  // Tahrirlanayotgan darsning o'zi shu kabina-soatda bo'lsa, u bo'sh joy hisobidan chiqariladi.
  const self = (roomId: number) => (current?.status === "assigned" && current.roomId === roomId && current.scheduledDate === date && current.scheduledHour === value.scheduledHour ? 1 : 0);
  const booked = (roomId: number) => (board?.slots.find((s) => s.roomId === roomId && s.hour === value.scheduledHour)?.booked ?? 0) - self(roomId);
  const rooms = board?.rooms ?? [];

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Kun</span>
          <DayInput value={date} min={todayIso()} onChange={(v) => set({ scheduledDate: v || undefined })} className={inputClass} aria-label="Dars kuni" />
        </label>
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Soat</span>
          <select value={value.scheduledHour ?? ""} onChange={(e) => set({ scheduledHour: e.target.value === "" ? undefined : Number(e.target.value) })} className={inputClass}>
            <option value="">Tanlang…</option>{HOURS.map((h) => <option key={h} value={h}>{hh(h)}</option>)}
          </select>
        </label>
      </div>
      <div className="flex gap-2">
        {([[false, "Kabinada", DoorOpen], [true, "Onlayn", Video]] as const).map(([online, label, Icon]) => (
          <button key={label} type="button" onClick={() => set({ online, roomId: online ? undefined : value.roomId })}
            className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${Boolean(value.online) === online ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"}`}>
            <Icon size={16} />{label}
          </button>
        ))}
      </div>
      {value.online ? (
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Telegram yoki Zoom havolasi (ixtiyoriy)</span>
          <input value={value.meetLink ?? ""} maxLength={300} placeholder="https://" onChange={(e) => set({ meetLink: e.target.value || undefined })} className={inputClass} />
        </label>
      ) : (
        <label className="block"><span className="mb-1 block text-sm font-semibold text-gray-700">Kabina</span>
          <select value={value.roomId ?? ""} onChange={(e) => set({ roomId: e.target.value ? Number(e.target.value) : undefined })} className={inputClass} disabled={!date || value.scheduledHour === undefined}>
            <option value="">{!date || value.scheduledHour === undefined ? "Avval kun va soatni tanlang" : "Kabinasiz"}</option>
            {rooms.map((r) => {
              const left = Math.max(0, r.capacity - booked(r.id));
              return <option key={r.id} value={r.id} disabled={left === 0}>{r.name}: {left === 0 ? "töla" : `${left} ta böş joy`}</option>;
            })}
          </select>
          {date && rooms.length === 0 && <span className="mt-1 block text-xs text-gray-500">Kabina yöq: Xonalar bölimida xonani «Support kabinasi» deb belgilang.</span>}
        </label>
      )}
      <p className="text-xs text-gray-500">Kun belgilansa öquvçiga xabar boradi, u «Boraman» yoki «Bora olmayman» deb javob beradi. Tasdiqlab kelmasa jeton ayriladi.</p>
    </div>
  );
}

/** Kabinalar bandligi: bugun har soatda nechta o'quvchi (5 tagacha). Har 30 soniyada yangilanadi. */
export function CabinsBoard() {
  const [date, setDate] = useState(todayIso());
  const [board, setBoard] = useState<CabinBoard | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => getCabins(date).then((b) => live && setBoard(b)).catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 30000);
    return () => { live = false; window.clearInterval(timer); };
  }, [date]);
  if (!board || board.rooms.length === 0) return null;
  const isToday = board.date === board.today;
  const slot = (roomId: number, hour: number) => board.slots.find((s) => s.roomId === roomId && s.hour === hour);

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-base font-bold text-gray-900">Kabinalar bandligi</h2>
        <DayInput value={date} onChange={(v) => v && setDate(v)} className={`${inputClass} w-36`} aria-label="Kun" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-center text-xs">
          <thead><tr><th className="px-2 py-1.5 text-left text-gray-500">Kabina</th>{HOURS.map((h) => <th key={h} className={`px-1 py-1.5 font-semibold ${isToday && h === board.nowHour ? "text-gray-900" : "text-gray-400"}`}>{hh(h)}</th>)}</tr></thead>
          <tbody>
            {board.rooms.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap px-2 py-1.5 text-left text-sm font-semibold text-gray-900">{r.name}{r.filialName && <span className="block text-xs font-normal text-gray-500">{r.filialName}</span>}</td>
                {HOURS.map((h) => {
                  const s = slot(r.id, h);
                  const n = s?.booked ?? 0;
                  const cls = n === 0 ? "bg-gray-50 text-gray-300" : n >= r.capacity ? "bg-red-50 font-bold text-red-700" : "bg-green-50 font-semibold text-green-800";
                  return <td key={h} className="px-0.5 py-1"><div title={s?.supportNames ?? ""} className={`rounded-md py-1.5 ${cls} ${isToday && h === board.nowHour ? "ring-2 ring-gray-900" : ""}`}>{n}/{r.capacity}</div></td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
