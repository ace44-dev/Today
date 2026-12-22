import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Eye } from "lucide-react";
import { adminBlob } from "../services/adminApi";
import {
  getAttendanceDay, listFilialGeo, manualCheck, reviewAttendance,
  type AttendanceDay, type AttendanceItem, type DayStatus, type FilialGeo,
} from "../services/hrApi";
import { FilterSelect } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, primaryButton, secondaryButton } from "./ui";

const nowrapButton = `${secondaryButton} whitespace-nowrap`;

const STATUS: Record<DayStatus, { label: string; style: string }> = {
  working: { label: "Ishda", style: "bg-emerald-50 text-emerald-700" },
  done: { label: "Ketdi", style: "bg-emerald-50 text-emerald-700" },
  late: { label: "Kech qoldi", style: "bg-amber-50 text-amber-700" },
  absent: { label: "Kelmadi", style: "bg-red-50 text-red-600" },
  upcoming: { label: "Kutilmoqda", style: "bg-gray-100 text-gray-600" },
  off: { label: "Dam", style: "bg-gray-100 text-gray-500" },
  leave: { label: "Ta’tilda", style: "bg-sky-50 text-sky-700" },
  rejected: { label: "Rad etilgan", style: "bg-red-50 text-red-600" },
};
const FLAG_TEXT: Record<string, string> = {
  outside_geofence: "Joylaşuv filialdan tashqarida",
  no_geo: "Joylaşuv aniqlanmadi",
  no_photo: "Selfi yöq",
  late: "Kech qoldi",
  early_leave: "Erta ketdi",
  manual: "Qölda belgilangan",
};
const STATUS_OPTIONS = (Object.keys(STATUS) as DayStatus[]).map((value) => ({ value, label: STATUS[value].label }));

const TASHKENT = 5 * 3600_000;
const todayKey = () => new Date(Date.now() + TASHKENT).toISOString().slice(0, 10);
const shiftDay = (key: string, days: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
const timeOf = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + TASHKENT).toISOString().slice(11, 16) : "—");

/** HR: kunlik davomat nazorati. Shubhali yozuvlarni tekşirish va qölda belgilaş. */
export default function HrAttendancePage() {
  const [date, setDate] = useState(todayKey);
  const [filial, setFilial] = useState("");
  const [status, setStatus] = useState("");
  const [filials, setFilials] = useState<FilialGeo[]>([]);
  const [data, setData] = useState<AttendanceDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [review, setReview] = useState<AttendanceItem | null>(null);

  useEffect(() => { listFilialGeo().then(setFilials).catch(() => undefined); }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setData(await getAttendanceDay(date, filial || undefined)); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [date, filial]);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => {
    const items = data?.items ?? [];
    const filtered = status ? items.filter((item) => item.dayStatus === status) : items;
    return [...filtered].sort((a, b) => Number(b.suspicious) - Number(a.suspicious));
  }, [data, status]);

  const manual = async (item: AttendanceItem, kind: "check-in" | "check-out") => {
    const text = kind === "check-in" ? "kiriş" : "çiqiş";
    if (!window.confirm(`${item.fullName} uçun ${text} qölda belgilansinmi?`)) return;
    try { await manualCheck(item.id, kind); await load(); } catch (e) { setError((e as Error).message); }
  };

  const s = data?.summary;
  const isToday = date === todayKey();
  return (
    <div>
      <PageHeader icon={<CalendarCheck size={20} />} title="Xodimlar (HR)" description="Telegram orqali selfi bilan belgilangan kelişlar. Şubhali yozuvlarni tekşiring." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button type="button" className={nowrapButton} onClick={() => setDate(shiftDay(date, -1))} aria-label="Oldingi kün"><ChevronLeft size={16} /></button>
          <input type="date" value={date} max={todayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} className={`${inputClass} w-44`} aria-label="Sana" />
          <button type="button" className={nowrapButton} onClick={() => setDate(shiftDay(date, 1))} disabled={isToday} aria-label="Keyingi kün"><ChevronRight size={16} /></button>
        </div>
        {!isToday && <button type="button" className={nowrapButton} onClick={() => setDate(todayKey())}>Bugun</button>}
        <FilterSelect label="Filial" value={filial} onChange={setFilial} options={filials.map((f) => ({ value: String(f.id), label: f.name }))} />
        <FilterSelect label="Holat" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      </div>

      {s && (
        <div className="mb-4 flex flex-wrap gap-2 text-sm">
          <Badge className="bg-emerald-50 text-emerald-700">Kelgan: {s.present} / {s.total - s.off - s.leave}</Badge>
          <Badge className="bg-amber-50 text-amber-700">Kech: {s.late}</Badge>
          <Badge className="bg-red-50 text-red-600">Kelmadi: {s.absent}</Badge>
          <Badge className="bg-sky-50 text-sky-700">Ta’tilda: {s.leave}</Badge>
          {s.suspicious > 0 && <Badge className="bg-amber-100 text-amber-800">Şubhali: {s.suspicious}</Badge>}
          {s.noShift > 0 && <Badge className="bg-gray-100 text-gray-600">Smenasiz: {s.noShift}</Badge>}
        </div>
      )}

      <ErrorNote message={error} />

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
        {!loading && rows.length === 0 ? (
          <EmptyState icon={<CalendarCheck size={32} />} title="Yozuv yöq" text="Bu kün uçun xodim yoki tanlangan holat bo‘yiça yozuv topilmadi." />
        ) : (
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
              <tr>
                <th className="px-3 py-3">Xodim</th>
                <th className="px-3 py-3">Filial</th>
                <th className="px-3 py-3">Smena</th>
                <th className="px-3 py-3">Kiriş</th>
                <th className="px-3 py-3">Çiqiş</th>
                <th className="px-3 py-3">Holat</th>
                <th className="px-3 py-3">Belgilar</th>
                <th className="px-3 py-3 text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {rows.map((item) => {
                const st = STATUS[item.dayStatus];
                const flags = item.flags.filter((flag) => FLAG_TEXT[flag] && flag !== "late");
                return (
                  <tr key={item.id} className={item.suspicious ? "bg-amber-50/40" : ""}>
                    <td className="px-3 py-3">
                      <div className="font-semibold text-gray-900">{item.fullName}</div>
                      <div className="text-xs text-gray-500">{item.positionName ?? ""}</div>
                    </td>
                    <td className="px-3 py-3 text-gray-600">{item.filialName ?? "Markaz"}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-600">{item.startTime ? `${item.startTime}–${item.endTime}` : <span className="text-amber-600">Belgilanmagan</span>}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-gray-800">{timeOf(item.checkInAt)}{item.lateMin ? <span className="ml-1 text-xs text-amber-600">+{item.lateMin}</span> : null}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-gray-800">{timeOf(item.checkOutAt)}</td>
                    <td className="px-3 py-3"><Badge className={st.style}>{st.label}</Badge></td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {flags.map((flag) => <Badge key={flag} className="bg-amber-50 text-amber-700">{FLAG_TEXT[flag]}</Badge>)}
                        {item.reviewStatus === "ok" && <Badge className="bg-emerald-50 text-emerald-700">Tasdiqlangan</Badge>}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        {item.attendanceId && <button type="button" className={nowrapButton} onClick={() => setReview(item)}><Eye size={15} /> Köriş</button>}
                        {isToday && (item.dayStatus === "absent" || item.dayStatus === "upcoming") && item.hasShift && <button type="button" className={nowrapButton} onClick={() => void manual(item, "check-in")}>Kiriş qöşiş</button>}
                        {isToday && (item.dayStatus === "working" || item.dayStatus === "late") && <button type="button" className={nowrapButton} onClick={() => void manual(item, "check-out")}>Çiqiş qöşiş</button>}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {review && <ReviewDialog item={review} onClose={() => setReview(null)} onSaved={async () => { setReview(null); await load(); }} />}
    </div>
  );
}

function ReviewDialog({ item, onClose, onSaved }: { item: AttendanceItem; onClose: () => void; onSaved: () => Promise<void> }) {
  const id = item.attendanceId!;
  const [photos, setPhotos] = useState<{ in?: string; out?: string }>({});
  const [note, setNote] = useState(item.reviewNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const urls: string[] = [];
    let alive = true;
    const grab = async (kind: "in" | "out", has: string | null) => {
      if (!has) return;
      try { const url = URL.createObjectURL(await adminBlob(`/hr/attendance/${id}/photo/${kind}`)); urls.push(url); if (alive) setPhotos((p) => ({ ...p, [kind]: url })); } catch { /* selfi yöq */ }
    };
    void grab("in", item.checkInPhoto);
    void grab("out", item.checkOutPhoto);
    return () => { alive = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [id, item.checkInPhoto, item.checkOutPhoto]);

  const decide = async (status: "ok" | "rejected") => {
    setBusy(true);
    setError("");
    try { await reviewAttendance(id, status, note.trim() || undefined); await onSaved(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  const shot = (url: string | undefined, label: string, at: string | null) => (
    <figure className="m-0">
      {url ? <img src={url} alt={label} className="aspect-[3/4] w-full rounded-xl object-cover" /> : <div className="grid aspect-[3/4] w-full place-items-center rounded-xl bg-gray-100 text-sm text-gray-500">Selfi yöq</div>}
      <figcaption className="mt-1.5 text-sm text-gray-600">{label} · {timeOf(at)}</figcaption>
    </figure>
  );

  return (
    <Dialog title={item.fullName} description={[item.positionName, item.filialName].filter(Boolean).join(" · ")} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3">
        {shot(photos.in, "Kiriş", item.checkInAt)}
        {item.checkOutAt ? shot(photos.out, "Çiqiş", item.checkOutAt) : <div className="grid place-items-center rounded-xl border border-dashed border-gray-200 text-sm text-gray-400">Hali çiqmagan</div>}
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {item.flags.filter((flag) => FLAG_TEXT[flag]).map((flag) => (
          <Badge key={flag} className="bg-amber-50 text-amber-700">
            {FLAG_TEXT[flag]}{flag === "outside_geofence" && item.checkInDistM ? ` · ${item.checkInDistM} m` : ""}{flag === "late" && item.lateMin ? ` · ${item.lateMin} daq` : ""}
          </Badge>
        ))}
      </div>
      <label className="mt-4 block text-sm font-medium text-gray-700">
        Izoh (ixtiyoriy)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={`${inputClass} mt-1`} placeholder="Masalan: filial tashqarisida mijoz bilan uçrashuv" />
      </label>
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end gap-2">
        <button type="button" className={nowrapButton} onClick={() => void decide("rejected")} disabled={busy}>Rad etiş</button>
        <button type="button" className={primaryButton} onClick={() => void decide("ok")} disabled={busy}>Tasdiqlaş</button>
      </div>
    </Dialog>
  );
}
