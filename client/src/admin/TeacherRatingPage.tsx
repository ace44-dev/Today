import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, Trophy } from "lucide-react";
import { getGroupRetakes, getTeacherRating, type Grade, type GroupRetake, type TeacherRating } from "../services/teacherRatingApi";
import { ErrorNote } from "./studentUi";
import { Badge, EmptyState, PageHeader } from "./ui";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const GRADE_CLASS: Record<Grade, string> = {
  alo: "bg-green-50 text-green-700", orta: "bg-amber-50 text-amber-700", chala: "bg-red-50 text-red-700",
};
const nowMonth = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const shift = (period: string, delta: number) => {
  if (period.length === 4) return String(Number(period) + delta);
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const label = (period: string) => period.length === 4 ? `${period}-yil` : (() => { const [y, m] = period.split("-"); return `${MONTHS[Number(m) - 1]} ${y}`; })();
const pct = (v: number | null) => (v === null ? "—" : `${String(v).replace(".", ",")}%`);

/** O'qituvchilar reytingi: 1-urinish natijasi, guruh va o'quvchilar soni; oy va yil o'qituvchisi. */
export default function TeacherRatingPage({ embedded = false }: { embedded?: boolean }) {
  const [kind, setKind] = useState<"month" | "year">("month");
  const [period, setPeriod] = useState(nowMonth());
  const [data, setData] = useState<TeacherRating | null>(null);
  const [retakes, setRetakes] = useState<GroupRetake[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    getTeacherRating(period).then((r) => { if (live) { setData(r); setError(""); } }).catch((e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [period]);
  useEffect(() => { getGroupRetakes().then((r) => setRetakes(r.items)).catch(() => setRetakes([])); }, []);

  const switchKind = (next: "month" | "year") => { setKind(next); setPeriod(next === "year" ? nowMonth().slice(0, 4) : nowMonth()); };
  const atEnd = kind === "year" ? period >= nowMonth().slice(0, 4) : period >= nowMonth();
  const best = data?.best;

  return (
    <div>
      {!embedded && (
        <PageHeader icon={<Trophy size={20} />} title="Öqituvçilar reytingi"
          description="Öquvçilarning uy vazifasi testidagi birinçi uriniş natijasi böyiça. Teng bölsa köp öquvçi va guruhi bor öqituvçi oldinda." />
      )}
      <ErrorNote message={error} />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
          {(["month", "year"] as const).map((k) => (
            <button key={k} type="button" onClick={() => switchKind(k)}
              className={`rounded-md px-4 py-1.5 text-sm font-semibold ${kind === k ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"}`}>{k === "month" ? "Oy" : "Yil"}</button>
          ))}
        </div>
        <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white">
          <button type="button" onClick={() => setPeriod(shift(period, -1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50" aria-label="Oldingi"><ChevronLeft size={16} /></button>
          <span className="min-w-36 px-2 text-center text-sm font-semibold capitalize text-gray-900">{label(period)}</span>
          <button type="button" disabled={atEnd} onClick={() => setPeriod(shift(period, 1))} className="grid h-10 w-9 place-items-center text-gray-600 hover:bg-gray-50 disabled:opacity-30" aria-label="Keyingi"><ChevronRight size={16} /></button>
        </div>
      </div>

      {data && (
        <section className="mb-4 flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-600"><Trophy size={22} /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-gray-500">{kind === "year" ? "Yil öqituvçisi" : "Oy öqituvçisi"}</p>
            {best ? (
              <p className="truncate text-lg font-bold text-gray-900">{best.fullName}
                <span className="ml-2 text-sm font-medium text-gray-500">{best.counted ? `1-uriniş: ${pct(best.firstAvg)} · ` : ""}{best.students} öquvçi · {best.groups} guruh</span>
              </p>
            ) : <p className="text-base font-semibold text-gray-500">Hali aniqlanmadi: öquvçilarning uy vazifasi testlari natijasi kerak.</p>}
          </div>
        </section>
      )}

      {data && (data.teachers.length === 0 ? <EmptyState icon={<Trophy size={22} />} title="Öqituvçi yöq" text="Bu filialda faol öqituvçi topilmadi." /> : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white">
          <table className="w-full min-w-[720px] whitespace-nowrap text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr><th className="px-4 py-2.5">#</th><th className="px-3 py-2.5">Öqituvçi</th><th className="px-3 py-2.5 text-right">Guruhlar</th>
                <th className="px-3 py-2.5 text-right">Öquvçilar</th><th className="px-3 py-2.5 text-right">1-uriniş örtaça</th><th className="px-4 py-2.5">Baho</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.teachers.map((t) => (
                <tr key={t.teacherId}>
                  <td className="px-4 py-2.5 font-bold tabular-nums text-gray-900">{t.rank}</td>
                  <td className="px-3 py-2.5"><b className="text-gray-900">{t.fullName}</b>{t.filialName && <span className="block text-xs text-gray-500">{t.filialName}</span>}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{t.groups}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{t.students}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{pct(t.firstAvg)}{t.attempts > 0 && <span className="block text-xs text-gray-500">{t.attempts} ta test</span>}</td>
                  <td className="px-4 py-2.5">
                    {t.grade && t.counted ? <Badge className={GRADE_CLASS[t.grade]}>{data.gradeLabels[t.grade]}</Badge>
                      : <span className="text-xs text-gray-500">{t.attempts ? `Kamida ${data.minAttempts} ta test kerak` : "Test hali yöq"}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {data && <p className="mt-2 text-xs text-gray-500">Baho: 50% dan past — chala, 50–80% — örta, 80% dan yuqori — a’lo. Guruh va öquvçilar soni bugungi holat.</p>}

      <GroupRetakes items={retakes} />
    </div>
  );
}

/** 1-urinish o'rtachasi 80% dan past bo'lgan guruh mavzulari: o'qituvchi shu mavzuni guruh bilan qayta o'tadi. */
export function GroupRetakes({ items }: { items: GroupRetake[] | null }) {
  if (!items || items.length === 0) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-1 flex items-center gap-2 text-base font-bold text-gray-900"><RotateCcw size={16} /> Guruh bilan qayta ötiş kerak</h2>
      <p className="mb-2 text-sm text-gray-500">Guruhning birinçi uriniş örtaçasi 80% dan past bölgan mavzular (oxirgi 60 kun).</p>
      <div className="divide-y divide-gray-100 rounded-2xl border border-gray-200 bg-white">
        {items.map((r) => (
          <div key={`${r.groupId}-${r.testId}`} className="flex flex-wrap items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-gray-900">{r.topic ?? "Mavzu"} <span className="font-normal text-gray-500">· {r.level}-daraja</span></p>
              <p className="text-xs text-gray-500">{r.groupName}{r.teacherName ? ` · ${r.teacherName}` : ""} · {r.attempts} / {r.members} öquvçi yeçgan</p>
            </div>
            <Badge className="bg-red-50 text-red-700">Örtaça {pct(r.avg)}</Badge>
          </div>
        ))}
      </div>
    </section>
  );
}
