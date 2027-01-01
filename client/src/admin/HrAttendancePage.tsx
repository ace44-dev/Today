import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, ChevronLeft, ChevronRight, Eye, Search } from "lucide-react";
import { adminBlob } from "../services/adminApi";
import {
  getAttendanceDay, listFilialGeo,
  type AttendanceDay, type AttendanceItem, type DayStatus, type FilialGeo,
} from "../services/hrApi";
import { FilterSelect } from "./listControls";
import { ErrorNote } from "./studentUi";
import { Badge, Dialog, EmptyState, PageHeader, inputClass, secondaryButton } from "./ui";
import { minutesText } from "../lib/duration";
import DayInput from "../components/DayInput";
import { hasText } from "../lib/alphabetFold";

const nowrapButton = `${secondaryButton} whitespace-nowrap`;

const STATUS: Record<DayStatus, { label: string; style: string }> = {
  working: { label: "Ishda", style: "bg-emerald-50 text-emerald-700" },
  done: { label: "Ketdi", style: "bg-emerald-50 text-emerald-700" },
  late: { label: "Kech qoldi", style: "bg-amber-50 text-amber-700" },
  absent: { label: "Kelmadi", style: "bg-red-50 text-red-600" },
  upcoming: { label: "Smena hali boşlanmagan", style: "bg-gray-100 text-gray-600" },
  off: { label: "Dam", style: "bg-gray-100 text-gray-500" },
  leave: { label: "Ta’tilda", style: "bg-sky-50 text-sky-700" },
  rejected: { label: "Rad etilgan", style: "bg-red-50 text-red-600" },
};
/** Jadval bo'limlari: avval e'tibor talab qiladiganlar, keyin ishdagilar, oxirida dam va ta'tildagilar. */
const GROUPS: Array<{ key: string; label: string; match: (item: AttendanceItem) => boolean }> = [
  { key: "check", label: "Tekşiruv kerak", match: (item) => item.suspicious },
  { key: "late", label: "Kech qolganlar", match: (item) => item.dayStatus === "late" },
  { key: "absent", label: "Kelmaganlar", match: (item) => item.dayStatus === "absent" || item.dayStatus === "rejected" },
  { key: "working", label: "Ishda", match: (item) => item.dayStatus === "working" },
  { key: "done", label: "Ishni tugatganlar", match: (item) => item.dayStatus === "done" },
  { key: "upcoming", label: "Hali kelmaganlar (kutilmoqda)", match: (item) => item.dayStatus === "upcoming" },
  { key: "leave", label: "Ta’tilda", match: (item) => item.dayStatus === "leave" },
  { key: "noshift", label: "Smena belgilanmagan (xodim kartasidan smena bering)", match: (item) => !item.hasShift },
  { key: "off", label: "Dam kuni", match: (item) => item.dayStatus === "off" },
];
const FLAG_TEXT: Record<string, string> = {
  outside_geofence: "Joylaşuv filialdan tashqarida",
  no_geo: "Joylaşuv aniqlanmadi",
  geo_weak: "Joylaşuv aniq emas (taxminiy)",
  no_photo: "Selfi yöq",
  face_mismatch: "Yuz namunaga mos kelmadi",
  face_unsure: "Yuz aniqlanmadi",
  late: "Kech qoldi",
  early_leave: "Erta ketdi",
  break_late: "Tanaffusdan kech qaytdi",
  break_auto_closed: "Tanaffusdan qaytiş bosilmagan",
  manual: "Qölda belgilangan",
};
const STATUS_OPTIONS = (Object.keys(STATUS) as DayStatus[]).map((value) => ({ value, label: STATUS[value].label }));

const TASHKENT = 5 * 3600_000;
const todayKey = () => new Date(Date.now() + TASHKENT).toISOString().slice(0, 10);
const shiftDay = (key: string, days: number) => new Date(new Date(`${key}T00:00:00Z`).getTime() + days * 86_400_000).toISOString().slice(0, 10);
const timeOf = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + TASHKENT).toISOString().slice(11, 16) : "—");

/** HR: kunlik davomat nazorati. Shubhali yozuvlarni tekşirish va qölda belgilaş. */
/** `readOnly` — menejer: faqat o'z filiali xodimlarini ko'radi va şubhali yozuvlarni tekşiradi (qölda kiriş/çiqiş va namuna rasm yöq). */
export default function HrAttendancePage({ readOnly = false }: { readOnly?: boolean }) {
  const [date, setDate] = useState(todayKey);
  const [filial, setFilial] = useState("");
  const [status, setStatus] = useState("");
  const [filials, setFilials] = useState<FilialGeo[]>([]);
  const [data, setData] = useState<AttendanceDay | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [review, setReview] = useState<AttendanceItem | null>(null);

  useEffect(() => { if (!readOnly) listFilialGeo().then(setFilials).catch(() => undefined); }, [readOnly]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setData(await getAttendanceDay(date, filial || undefined)); }
    catch (e) { setError((e as Error).message); }
    finally { setLoading(false); }
  }, [date, filial]);
  useEffect(() => { void load(); }, [load]);

  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const items = data?.items ?? [];
    const needle = query.trim().toLowerCase();
    const filtered = items.filter((item) => (!status || item.dayStatus === status) && (!needle || hasText(item.fullName, needle) || hasText((item.positionName ?? ""), needle)));
    return [...filtered].sort((a, b) => (a.filialName ?? "").localeCompare(b.filialName ?? "", "uz") || a.fullName.localeCompare(b.fullName, "uz"));
  }, [data, status, query]);

  const groups = useMemo(() => {
    const taken = new Set<number>();
    return GROUPS.map((group) => {
      const items = rows.filter((item) => !taken.has(item.id) && group.match(item));
      items.forEach((item) => taken.add(item.id));
      return { key: group.key, label: group.label, items };
    }).filter((group) => group.items.length > 0);
  }, [rows]);

  const s = data?.summary;
  const isToday = date === todayKey();
  return (
    <div>
      <PageHeader icon={<CalendarCheck size={20} />} title="Xodimlar davomati" description="Telegram orqali selfi bilan belgilangan kelişlar. Yuz va joylaşuv avtomatik tekşiriladi." />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <button type="button" className={nowrapButton} onClick={() => setDate(shiftDay(date, -1))} aria-label="Oldingi kün"><ChevronLeft size={16} /></button>
          <DayInput value={date} max={todayKey()} onChange={(v) => v && setDate(v)} className={`${inputClass} w-44`} aria-label="Sana" />
          <button type="button" className={nowrapButton} onClick={() => setDate(shiftDay(date, 1))} disabled={isToday} aria-label="Keyingi kün"><ChevronRight size={16} /></button>
        </div>
        {!isToday && <button type="button" className={nowrapButton} onClick={() => setDate(todayKey())}>Bugun</button>}
        {!readOnly && <FilterSelect label="Filial" value={filial} onChange={setFilial} options={filials.map((f) => ({ value: String(f.id), label: f.name }))} />}
        <FilterSelect label="Holat" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
        <label className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" aria-hidden="true" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} className={`${inputClass} w-56 pl-9`} placeholder="Ism yoki lavozim" aria-label="Qidirüv" />
        </label>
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
          <EmptyState icon={<CalendarCheck size={32} />} title="Yozuv yöq" text="Bu kun uçun xodim yoki tanlangan holat böyiça yozuv topilmadi." />
        ) : (
          <table className="hr-att-table w-full min-w-[860px] text-left text-sm">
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
              {groups.map((group) => (
                <Fragment key={group.key}>
                  <tr className="bg-gray-50 hr-att-group"><td colSpan={8} className="px-3 py-2 text-xs font-semibold text-gray-600">{group.label} · {group.items.length}</td></tr>
                  {group.items.map((item) => {
                const st = STATUS[item.dayStatus];
                const flags = item.flags.filter((flag) => FLAG_TEXT[flag] && flag !== "late");
                return (
                  <tr key={item.id} className={`hr-att-row${item.suspicious ? " bg-amber-50/40" : ""}`}>
                    <td data-label="Xodim" className="px-3 py-3">
                      <div className="font-semibold text-gray-900">{item.fullName}</div>
                      <div className="text-xs text-gray-500">{item.positionName ?? ""}</div>
                    </td>
                    <td data-label="Filial" className="px-3 py-3 text-gray-600">{item.filialName ?? "Markaz"}</td>
                    <td data-label="Smena" className="whitespace-nowrap px-3 py-3 text-gray-600">{item.startTime ? `${item.startTime}–${item.endTime}` : <span className="text-amber-600">Belgilanmagan</span>}</td>
                    <td data-label="Kiriş" className="whitespace-nowrap px-3 py-3 tabular-nums text-gray-800">{timeOf(item.checkInAt)}{item.lateMin ? <span className="ml-1 text-xs text-amber-600">+{minutesText(item.lateMin)}</span> : null}</td>
                    <td data-label="Çiqiş" className="whitespace-nowrap px-3 py-3 tabular-nums text-gray-800">{timeOf(item.checkOutAt)}</td>
                    <td data-label="Holat" className="px-3 py-3"><Badge className={st.style}>{st.label}</Badge></td>
                    <td data-label="Belgilar" className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {flags.map((flag) => <Badge key={flag} className="bg-amber-50 text-amber-700">{FLAG_TEXT[flag]}</Badge>)}
                        {item.reviewStatus === "ok" && item.checkInAt && <Badge className="bg-emerald-50 text-emerald-700">Tekşiruvdan ötdi</Badge>}
                      </div>
                    </td>
                    <td data-label="Amal" className="px-3 py-3">
                      <div className="flex justify-end gap-2">
                        {item.attendanceId && <button type="button" className={nowrapButton} onClick={() => setReview(item)}><Eye size={15} /> Köriş</button>}
                      </div>
                    </td>
                  </tr>
                );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {review && <ReviewDialog item={review} onClose={() => setReview(null)} />}
    </div>
  );
}

function ReviewDialog({ item, onClose }: { item: AttendanceItem; onClose: () => void }) {
  const id = item.attendanceId!;
  const [photos, setPhotos] = useState<{ in?: string; out?: string }>({});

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
            {FLAG_TEXT[flag]}{flag === "outside_geofence" && item.checkInDistM ? ` · ${item.checkInDistM} m` : ""}{flag === "late" && item.lateMin ? ` · ${minutesText(item.lateMin)}` : ""}
          </Badge>
        ))}
      </div>
      {item.checkInPhoto && (
        <p className="mt-3 text-sm text-gray-600">
          {item.faceStatus === "match" ? "Yuz namunaga mos (avtomatik tekşirildi)." : item.faceStatus ? "Yuz tekşiruvi: " + item.faceStatus : "Yuz tekşirilmagan (eski yozuv)."}
        </p>
      )}
      <p className="mt-3 text-sm text-gray-500">Davomat tizim tomonidan avtomatik tekşiriladi: yuz va joylaşuvdan ötmagan kiriş yozilmaydi, qölda tasdiqlaş yöq.</p>
    </Dialog>
  );
}
