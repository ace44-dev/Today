import { useCallback, useEffect, useState } from "react";
import { MonitorPlay } from "lucide-react";
import { adminApi } from "../services/adminApi";
import { assetUrl } from "../services/siteApi";
import type { LessonState, TeacherLessonRecord } from "../services/teacherApi";
import { EmptyState, inputClass, PageHeader } from "./ui";
import DayInput from "../components/DayInput";

type ControlItem = {
  groupId: number; groupName: string; filialName: string | null; teacherName: string | null;
  startTime: string; endTime: string; state: LessonState; lesson: TeacherLessonRecord | null;
};
type ControlData = {
  date: string;
  summary: { total: number; started: number; late: number; missed: number; outside: number; reports: number };
  items: ControlItem[];
};

const STATE: Record<LessonState, { label: string; tone: string }> = {
  upcoming: { label: "Hali boşlanmagan", tone: "bg-slate-100 text-slate-600" },
  ready: { label: "Boşlaş vaqti", tone: "bg-amber-50 text-amber-700" },
  running: { label: "Davom etmoqda", tone: "bg-emerald-50 text-emerald-700" },
  can_end: { label: "Tugatiş kutilmoqda", tone: "bg-amber-50 text-amber-700" },
  ended: { label: "Tugatildi", tone: "bg-emerald-50 text-emerald-700" },
  missed: { label: "Boşlanmadi", tone: "bg-rose-50 text-rose-700" },
  not_ended: { label: "Tugatilmadi", tone: "bg-rose-50 text-rose-700" },
  no_record: { label: "Yozuv yöq", tone: "bg-slate-100 text-slate-500" },
};

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("uz-UZ", { hour: "2-digit", minute: "2-digit", hour12: false }) : "");
const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Rahbariyat: o'qituvchilar darsni vaqtida boshladimi, filialda tugatdimi, hisobot yozdimi. */
export default function LessonControlPage() {
  const [date, setDate] = useState(todayIso);
  const [data, setData] = useState<ControlData | null>(null);
  const [error, setError] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setPhoto(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo]);

  const load = useCallback(() => {
    setError("");
    adminApi<ControlData>(`/lessons/control?date=${encodeURIComponent(date)}`)
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Yuklab bölmadi."));
  }, [date]);

  useEffect(() => {
    load();
    const timer = window.setInterval(load, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const s = data?.summary;
  return (
    <div className="space-y-5">
      <PageHeader
        icon={<MonitorPlay className="h-5 w-5" />}
        title="Darslar nazorati"
        description="Öqituvçi har darsda “Darsni boşladim” va “Darsni tugatdim” ni bosadi. Keçikiş va filialdan taşqarida tugatiş jarimaga tuşadi."
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          <span className="text-slate-600">Sana</span>
          <DayInput className={inputClass} value={date} max={todayIso()} onChange={(v) => v && setDate(v)} />
        </label>
        {s && (
          <dl className="flex flex-wrap gap-2 text-sm">
            {[
              ["Darslar", s.total], ["Boşlandi", s.started], ["Keçikdi", s.late],
              ["Boşlanmadi", s.missed], ["Filialdan taşqarida", s.outside], ["Hisobot yozildi", s.reports],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">{error}</p>}
      {data && !data.items.length && (
        <div className="rounded-xl border border-slate-200 bg-white"><EmptyState icon={<MonitorPlay className="h-6 w-6" />} title="Bu kunda dars yöq" text="Guruhlar jadvali böş yoki bu hafta kunida dars qöyilmagan." /></div>
      )}

      {data && data.items.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">Vaqt</th>
                <th className="px-4 py-3 font-medium">Guruh</th>
                <th className="px-4 py-3 font-medium">Öqituvçi</th>
                <th className="px-4 py-3 font-medium">Holat</th>
                <th className="px-4 py-3 font-medium">Boşladi</th>
                <th className="px-4 py-3 font-medium">Tugatdi</th>
                <th className="px-4 py-3 font-medium">Hisobot</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((item) => {
                const l = item.lesson;
                return (
                  <tr key={`${item.groupId}-${item.startTime}`} className="align-top">
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">{item.startTime}–{item.endTime}</td>
                    <td className="px-4 py-3"><b>{item.groupName}</b>{item.filialName && <div className="text-xs text-slate-500">{item.filialName}</div>}</td>
                    <td className="px-4 py-3">{item.teacherName ?? "—"}</td>
                    <td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${STATE[item.state].tone}`}>{STATE[item.state].label}</span></td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {l?.startedAt ? <>{clock(l.startedAt)}{l.lateMin > 0 && <div className="text-xs text-rose-700">{l.lateMin} daq keçikiş</div>}</>
                        : l?.missed ? <span className="text-xs text-rose-700">Hisobga {l.lateMin} daq keçikiş</span> : "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      {l?.endedAt ? <>{clock(l.endedAt)}
                        <div className={`text-xs ${l.endOutside ? "text-rose-700" : "text-slate-500"}`}>
                          {l.endOutside ? `Filialdan taşqarida${l.endDistanceM != null ? ` (${l.endDistanceM} m)` : ""}` : l.endDistanceM != null ? `Filialda (${l.endDistanceM} m)` : "Joylaşuv yöq"}
                        </div></> : "—"}
                    </td>
                    <td className="max-w-xs px-4 py-3">
                      {l?.reportAt ? <>
                        <p className="line-clamp-3 whitespace-pre-wrap">{l.reportText}</p>
                        {l.reportPhotoUrl && <button type="button" onClick={() => setPhoto(assetUrl(l.reportPhotoUrl))} className="mt-1 block">
                          <img src={assetUrl(l.reportPhotoUrl)} alt="Hisobot rasmi" className="h-14 w-20 rounded-md object-cover" />
                        </button>}
                      </> : <span className="text-slate-400">Yozilmagan</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {photo && (
        <button type="button" onClick={() => setPhoto(null)} className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6" aria-label="Rasmni yopiş">
          <img src={photo} alt="Hisobot rasmi" className="max-h-full max-w-full rounded-lg" />
        </button>
      )}
    </div>
  );
}
