import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarClock, UserCheck } from "lucide-react";
import { getExpectedVisits, markVisitArrived, type ExpectedVisit } from "../services/salesApi";
import { displayPhone, telHref } from "../lib/phone";
import { panelPath } from "../services/subdomains";
import { Badge } from "./ui";
import { ErrorNote } from "./studentUi";

const whenText = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ru-RU", { timeZone: "Asia/Tashkent", dateStyle: "short", timeStyle: "short" }) : "—");

/** Qabul: sotuv markazga kelishini kelishgan mijozlar. Menejer kutib oladi, «Keldi» deb belgilaydi va anketani oldindan to'ldirilgan holda ochadi. */
export default function ExpectedVisits() {
  const navigate = useNavigate();
  const [items, setItems] = useState<ExpectedVisit[] | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(() => {
    getExpectedVisits().then(setItems).catch((cause: unknown) => { setItems([]); setError(cause instanceof Error ? cause.message : "Kutilayotgan mijozlarni yuklab bölmadi."); });
  }, []);
  useEffect(load, [load]);

  async function receive(item: ExpectedVisit) {
    setBusyId(item.id);
    setError("");
    try {
      if (!item.arrivedAt) await markVisitArrived(item.id);
      navigate(panelPath(`/admin/students/new?lead=${item.id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Belgilab bölmadi.");
      load();
    } finally {
      setBusyId(null);
    }
  }

  if (!items || items.length === 0) return <ErrorNote message={error} />;
  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4" aria-label="Kutilayotgan mijozlar">
      <div className="mb-3 flex items-center gap-2">
        <CalendarClock size={18} className="text-teal-700" />
        <h3 className="text-base font-bold text-gray-900">Sotuvdan kelayotgan mijozlar</h3>
        <Badge className="bg-teal-100 text-teal-800">{items.length}</Badge>
        <span className="ml-auto text-xs text-gray-500">Kelganda «Keldi» ni bosing — anketa ma’lumotlari oldindan töldiriladi.</span>
      </div>
      <ErrorNote message={error} />
      <ul className="grid gap-2 md:grid-cols-2">
        {items.map(item => (
          <li key={item.id} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-3">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-gray-900">{item.name}{item.course ? <span className="font-normal text-gray-500"> · {item.course}</span> : null}</div>
              <div className="text-xs text-gray-600">
                <a href={telHref(item.phone)} className="font-semibold text-green-700">{displayPhone(item.phone)}</a>
                {" · "}Vaqti: {whenText(item.visitAt)}{item.filialName ? ` · ${item.filialName}` : ""}
              </div>
              {item.assigneeName && <div className="text-xs text-gray-500">Sotuvçi: {item.assigneeName}</div>}
            </div>
            {item.arrivedAt && <Badge className="bg-green-100 text-green-800">Keldi</Badge>}
            <button
              type="button"
              disabled={busyId === item.id}
              onClick={() => receive(item)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[10px] bg-green-600 px-3 text-sm font-semibold text-white transition hover:bg-green-700 disabled:opacity-60"
            >
              <UserCheck size={16} /> {item.arrivedAt ? "Anketa" : "Keldi"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
