import { useEffect, useState } from "react";
import { Tablet } from "lucide-react";
import { getTablets, type ServerTablet } from "../qabul/tabletApi";

type State = "free" | "busy" | "offline";
const stateOf = (tablet: ServerTablet): State => (tablet.assignment ? "busy" : tablet.online ? "free" : "offline");

const STYLE: Record<State, string> = {
  free: "border-green-200 bg-green-50 text-green-800",
  busy: "border-amber-200 bg-amber-50 text-amber-900",
  offline: "border-gray-200 bg-gray-50 text-gray-500",
};

/** Imtihon planshetlari: qaysi biri bo'sh, qaysi biri band. Hammasi band bo'lsa, imtihonchi oldiga borish shart emas. */
export default function TabletsStrip() {
  const [tablets, setTablets] = useState<ServerTablet[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () => getTablets().then((rows) => { if (alive) setTablets(rows); }).catch(() => { /* keyingi so'rovda qayta uriniladi */ });
    void load();
    const timer = window.setInterval(() => void load(), 15000);
    return () => { alive = false; window.clearInterval(timer); };
  }, []);

  if (!tablets || tablets.length === 0) return null;
  const free = tablets.filter((tablet) => stateOf(tablet) === "free").length;
  const busy = tablets.filter((tablet) => stateOf(tablet) === "busy").length;

  return (
    <section aria-label="Imtihon planşetlari" className="flex flex-wrap items-center gap-2 rounded-2xl border border-gray-200 bg-white/70 px-4 py-3">
      <span className="flex items-center gap-2 pr-2 text-sm font-bold text-gray-900"><Tablet size={16} /> Planşetlar</span>
      {tablets.map((tablet) => {
        const state = stateOf(tablet);
        const label = state === "free" ? "böş" : state === "busy" ? "band" : "öçiq";
        const title = tablet.assignment ? `${tablet.assignment.studentName} · ${tablet.assignment.subject}` : label;
        return (
          <span key={tablet.id} title={title} className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${STYLE[state]}`}>
            {tablet.id}-planşet · {label}
            {tablet.assignment && <span className="max-w-[9rem] truncate font-normal">· {tablet.assignment.studentName}</span>}
          </span>
        );
      })}
      <span className={`ml-auto text-sm font-semibold ${free === 0 ? "text-amber-700" : "text-green-700"}`}>
        {free > 0 ? `Böş: ${free} ta` : busy > 0 ? "Hammasi band: imtihonçiga hozir yubormang" : "Planşetlar öçiq: imtihon olinmaydi"}
      </span>
    </section>
  );
}
