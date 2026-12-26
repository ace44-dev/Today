import { useEffect, useState } from "react";
import { Hourglass } from "lucide-react";
import { getWaitingGroups, type WaitingGroup } from "../services/salesApi";
import { levelName } from "../qabul/levels";
import { EmptyState, PageHeader } from "../admin/ui";

const DAYS = ["Du", "Se", "Chor", "Pay", "Ju", "Şan", "Yak"];
const ACTIVATE_MIN = 7;

/** Bir xil vaqtli kunlar birlashtiriladi: "Du, Chor, Ju · 15:00–16:30". */
const scheduleText = (schedule: WaitingGroup["schedule"]) => {
  const byTime = new Map<string, string[]>();
  for (const slot of schedule) {
    const key = `${slot.start_time}–${slot.end_time}`;
    byTime.set(key, [...(byTime.get(key) ?? []), DAYS[slot.day_of_week - 1]]);
  }
  return [...byTime].map(([time, days]) => `${days.join(", ")} · ${time}`).join("; ") || "Vaqt belgilanmagan";
};

/** Kutilayotgan guruhlar: hali oçilmagan, öquvçi yig'ilayotgan guruhlar. Sotuv shu guruhlarga odam taklif qiladi. */
export default function WaitingGroupsPage() {
  const [items, setItems] = useState<WaitingGroup[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getWaitingGroups().then(setItems).catch((err: Error) => setError(err.message)); }, []);

  return (
    <div className="space-y-5">
      <PageHeader icon={<Hourglass className="h-5 w-5" />} title="Kutilayotgan guruhlar"
        description={`Hali oçilmagan guruhlar: qaysi fan, qaçon, nechta öquvçi yig‘ildi. Guruh kamida ${ACTIVATE_MIN} öquvçi bilan oçiladi.`} />
      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <p className="text-sm text-gray-500">Yuklanmoqda…</p>}
      {items && items.length === 0 && <EmptyState icon={<Hourglass className="h-6 w-6" />} title="Kutilayotgan guruh yöq" text="Menejer yangi guruhni «kutilayotgan» qilib oçsa, şu yerda çiqadi." />}
      {items && items.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((g) => {
            const left = Math.max(0, ACTIVATE_MIN - g.memberCount);
            return (
              <article key={g.id} className="rounded-2xl border border-gray-200 bg-white p-4">
                <h3 className="font-bold text-gray-900">{g.name}</h3>
                <p className="text-sm text-gray-600">{g.subject} · {levelName(g.subject, g.level)}</p>
                <p className="mt-2 text-sm text-gray-700">{scheduleText(g.schedule)}</p>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-2xl font-bold text-gray-900">{g.memberCount}<span className="text-sm font-normal text-gray-500"> / {g.capacity} öquvçi</span></span>
                  <span className={`text-xs font-semibold ${left ? "text-amber-700" : "text-green-700"}`}>{left ? `Oçiş uçun yana ${left} ta` : "Oçişga tayyor"}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-amber-500" style={{ width: `${Math.min(100, (g.memberCount / Math.max(1, g.capacity)) * 100)}%` }} /></div>
                <p className="mt-2 text-xs text-gray-500">{[g.filialName, g.teacherName && `Öqituvçi: ${g.teacherName}`, g.managerName && `Menejer: ${g.managerName}`].filter(Boolean).join(" · ")}</p>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
