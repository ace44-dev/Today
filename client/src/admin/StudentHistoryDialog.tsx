import { useEffect, useState } from "react";
import { getStudentHistory, type StudentHistory, type StudentHistoryEvent } from "../services/api";
import { ErrorNote } from "./studentUi";
import { Dialog } from "./ui";

const KIND_STYLE: Record<StudentHistoryEvent["kind"], string> = {
  sale: "bg-sky-100 text-sky-700", registered: "bg-emerald-100 text-emerald-700", deal: "bg-emerald-100 text-emerald-700",
  group_join: "bg-indigo-100 text-indigo-700", departure: "bg-rose-100 text-rose-700", transfer: "bg-amber-100 text-amber-700",
  absent: "bg-rose-100 text-rose-700", late: "bg-amber-100 text-amber-700", makeup: "bg-violet-100 text-violet-700",
  topic_test: "bg-teal-100 text-teal-700", exam: "bg-teal-100 text-teal-700", payment: "bg-emerald-100 text-emerald-700",
};
const KIND_LABEL: Record<StudentHistoryEvent["kind"], string> = {
  sale: "Sotuv", registered: "Qabul", deal: "Moliyaçi", group_join: "Guruh", departure: "Ketdi", transfer: "Köçiriş",
  absent: "Davomat", late: "Davomat", makeup: "Support", topic_test: "Test", exam: "Imtihon", payment: "Tölov",
};
const FILTERS: Array<{ id: string; label: string; kinds: StudentHistoryEvent["kind"][] | null }> = [
  { id: "all", label: "Hammasi", kinds: null },
  { id: "att", label: "Davomat", kinds: ["absent", "late"] },
  { id: "sale", label: "Sotuv", kinds: ["sale", "registered", "deal"] },
  { id: "study", label: "Support va testlar", kinds: ["makeup", "topic_test", "exam"] },
  { id: "money", label: "Tölovlar", kinds: ["payment"] },
];

const when = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const sum = (n: number) => `${Math.round(n).toLocaleString("ru-RU")} söm`;

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: "bad" | "good" }) {
  const color = tone === "bad" ? "text-rose-700" : tone === "good" ? "text-emerald-700" : "text-gray-900";
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`text-lg font-bold ${color}`}>{value}</p>
    </div>
  );
}

/** Ketgan o'quvchining to'liq tarixi: kimning kamchiligi borligini bir qarashda ko'rsatadi. */
export function StudentHistoryDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const [data, setData] = useState<StudentHistory | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    let alive = true;
    getStudentHistory(studentId)
      .then((result) => { if (alive) setData(result); })
      .catch((cause) => { if (alive) setError(cause instanceof Error ? cause.message : "Tarixni yuklab bölmadi."); });
    return () => { alive = false; };
  }, [studentId]);

  const kinds = FILTERS.find((f) => f.id === filter)?.kinds ?? null;
  const events = data ? data.events.filter((e) => !kinds || kinds.includes(e.kind)) : [];
  const s = data?.summary;

  return (
    <Dialog title={data ? `${data.student.fullName}: tarix` : "Öquvçi tarixi"} description={data?.student.filialName ?? undefined} onClose={onClose} wide>
      <ErrorNote message={error} />
      {!data && !error && <p className="py-6 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      {data && s && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Kelmagan kunlar" value={s.absent} tone={s.absent ? "bad" : undefined} />
            <Stat label="Kech qolgan" value={s.late} />
            <Stat label="Menejer izohsiz qoldirgan" value={s.notContacted} tone={s.notContacted ? "bad" : "good"} />
            <Stat label="Support: ötilgan / jami" value={`${s.makeupDone} / ${s.makeupTotal}`} tone={s.makeupTotal > s.makeupDone ? "bad" : undefined} />
            <Stat label="Sotuv qöng‘iroqlari" value={s.salesCalls} />
            <Stat label="Yiqilgan testlar" value={s.testsFailed} tone={s.testsFailed ? "bad" : undefined} />
            <Stat label="Tölangan" value={sum(s.paid)} />
            <Stat label="Oxirgi tölov" value={s.lastPaymentAt ? new Date(s.lastPaymentAt).toLocaleDateString("ru-RU") : "yöq"} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" onClick={() => setFilter(f.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filter === f.id ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
                {f.label}
              </button>
            ))}
          </div>
          {events.length === 0 && <p className="rounded-xl bg-gray-50 px-4 py-6 text-center text-sm text-gray-500">Bu bölimda yozuv yöq.</p>}
          <ol className="space-y-2">
            {events.map((e, i) => (
              <li key={`${e.kind}-${e.at}-${i}`} className="flex gap-3 rounded-xl border border-gray-100 px-3 py-2.5">
                <span className={`h-fit shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${KIND_STYLE[e.kind]}`}>{KIND_LABEL[e.kind]}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className={`text-sm font-semibold ${e.passed === false ? "text-rose-700" : "text-gray-900"}`}>{e.title}{e.passed === false && " (ötmadi)"}</p>
                    <span className="whitespace-nowrap text-xs text-gray-500">{when(e.at)}</span>
                  </div>
                  {e.detail && <p className="mt-0.5 text-sm text-gray-600">{e.detail}</p>}
                  {e.kind === "absent" && (e.contactNote
                    ? <p className="mt-1 text-sm text-gray-700"><span className="font-semibold">Menejer izohi:</span> {e.contactNote}{e.by && <span className="text-gray-500"> ({e.by})</span>}</p>
                    : <p className="mt-1 text-sm font-semibold text-rose-700">Menejer izoh yozmagan</p>)}
                  {e.kind !== "absent" && e.by && <p className="mt-0.5 text-xs text-gray-500">{e.by}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </Dialog>
  );
}
