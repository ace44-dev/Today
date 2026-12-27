import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  Cake, CalendarCheck, CalendarOff, CheckCircle2, ChevronRight, ClipboardCheck, Clock, GraduationCap, Home, Hourglass, Inbox, ScanFace,
} from "lucide-react";
import { LEAVE_KINDS, getHrDashboard, type DashboardPerson, type HrDashboard } from "../services/hrApi";
import { hrPath } from "../services/subdomains";
import { ErrorNote } from "./studentUi";
import { PageHeader } from "./ui";

const WEEKDAYS = ["Yakşanba", "Duşanba", "Seşanba", "Çorşanba", "Payşanba", "Juma", "Şanba"];
const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const kindLabel = (kind: string) => LEAVE_KINDS.find((k) => k.value === kind)?.label ?? kind;
const shortDate = (value: string) => { const [, m, d] = value.split("-"); return `${d}.${m}`; };
const longDate = (value: string) => {
  const [y, m, d] = value.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${d} ${MONTHS[m - 1]}`;
};
const dayWord = (n: number) => (n === 0 ? "bugun" : n === 1 ? "ertaga" : `${n} kundan keyin`);
const time = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }) : "");
const lateText = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} soat${min % 60 ? ` ${min % 60} daq` : ""}` : `${min} daq`);
const card = "rounded-2xl border border-gray-200 bg-white";
/** Panel mavzusi yashil Tailwind ranglarini to'q rangga almashtiradi: davomat yashili aniq qolsin. */
const ON_TIME = "#16a34a";

/** Bugun kelganlar va kelmaganlar ro'yxatidagi bitta qator. */
function Person({ p, right }: { p: DashboardPerson; right: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-gray-900">{p.fullName}</span>
        <span className="block truncate text-xs text-gray-500">{[p.positionName, p.filialName].filter(Boolean).join(", ")}</span>
      </span>
      <span className="shrink-0 text-xs tabular-nums text-gray-600">{right}</span>
    </li>
  );
}

/** HR bosh sahifasi: bugungi davomat, bajarilishi kerak ishlar va yaqin 7 kun. Bo'sh bloklar ko'rsatilmaydi. */
export default function HrDashboardPage() {
  const [data, setData] = useState<HrDashboard | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { getHrDashboard().then(setData).catch((err: Error) => setError(err.message)); }, []);

  if (!data) {
    return (
      <div>
        <PageHeader icon={<Home size={20} />} title="Bosh sahifa" />
        <ErrorNote message={error} />
        {!error && <p className="py-12 text-center text-sm text-gray-500">Yuklanmoqda…</p>}
      </div>
    );
  }

  const s = data.attendance.summary;
  const late = s.late ?? 0;
  const came = (s.working ?? 0) + (s.done ?? 0) + late;
  const absent = s.absent ?? 0;
  const waiting = s.upcoming ?? 0;
  // Bugun ishlashi kerak bo'lganlar: dam olish, ta'til va smenasizlar bu songa kirmaydi.
  const expected = came + absent + waiting;
  const pct = (n: number) => `${(n / (expected || 1)) * 100}%`;

  const todo = [
    { n: data.leaves.pending, label: "Ta‘til so‘rovlari", hint: "Javob kutmoqda", to: "/leaves", icon: <CalendarOff size={18} /> },
    { n: data.applications.new, label: "Yangi arizalar", hint: "Işga kiriş uçun", to: "/employees?view=applications", icon: <Inbox size={18} /> },
    { n: s.noShift ?? 0, label: "Smenasi yöq xodimlar", hint: "Davomati hisoblanmaydi", to: "/settings", icon: <Clock size={18} /> },
    { n: data.noFace ?? 0, label: "Yuz rasmi yöq xodimlar", hint: "Davomatdan öta olmaydi", to: "/employees", icon: <ScanFace size={18} /> },
    { n: data.tests.grading, label: "Baholaş kutmoqda", hint: "Yozma va og‘zaki javoblar", to: "/grading", icon: <ClipboardCheck size={18} /> },
    { n: (data.tests.examsPending ?? 0) + data.tests.pendingAssignments, label: "Topşirilmagan imtihonlar", hint: "Xodimlar hali topşirmagan", to: "/exams", icon: <GraduationCap size={18} /> },
  ].filter((t) => t.n > 0);

  const soon = [
    ...data.birthdays.map((b) => ({ key: `b${b.employeeId}`, icon: <Cake size={16} className="text-pink-600" />, name: b.fullName, note: `${b.turns} yoşga töladi`, right: dayWord(b.inDays), to: undefined as string | undefined })),
    ...data.leaves.upcoming.map((l) => ({ key: `l${l.id}`, icon: <CalendarOff size={16} className="text-sky-600" />, name: l.fullName, note: kindLabel(l.kind), right: `${shortDate(l.dateFrom)}–${shortDate(l.dateTo)}`, to: "/leaves" })),
    ...data.probation.map((p) => ({ key: `p${p.employeeId}`, icon: <Hourglass size={16} className="text-amber-600" />, name: p.fullName, note: `Sinovda${p.positionName ? `, ${p.positionName}` : ""}`, right: `${p.paidDays}/${p.days} kun`, to: "/employees" })),
  ];

  const offNote = [
    s.off ? `${s.off} tasi dam olişda` : "",
    s.leave ? `${s.leave} tasi ta‘tilda` : "",
  ].filter(Boolean).join(", ");

  return (
    <div>
      <PageHeader
        icon={<Home size={20} />}
        title="Bosh sahifa"
        description={`${longDate(data.date)} · ${data.employees.total} ta xodim${data.employees.probation ? `, ${data.employees.probation} tasi sinovda` : ""}`}
      />
      <ErrorNote message={error} />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section className={`${card} p-5`} aria-labelledby="hr-today">
          <header className="flex items-center justify-between gap-2">
            <h2 id="hr-today" className="text-base font-semibold text-gray-900">Bugungi davomat</h2>
            <Link to={hrPath("/attendance")} className="inline-flex items-center gap-1 text-sm font-medium text-green-700 hover:underline">
              <CalendarCheck size={15} />Batafsil
            </Link>
          </header>

          {expected === 0 ? (
            <div className="mt-4 rounded-xl bg-gray-50 px-4 py-6 text-center">
              <p className="text-sm font-medium text-gray-800">Bugun hech kimning işi yöq.</p>
              {offNote && <p className="mt-1 text-sm text-gray-500">{offNote[0].toUpperCase() + offNote.slice(1)}.</p>}
            </div>
          ) : (
            <>
              <p className="mt-3 text-gray-900">
                <span className="text-4xl font-semibold tabular-nums">{came}</span>
                <span className="ml-1.5 text-lg text-gray-500">/ {expected}</span>
                <span className="ml-2 text-sm text-gray-600">xodim keldi</span>
              </p>
              <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-gray-100" role="img"
                aria-label={`Keldi ${came}, şundan kech qoldi ${late}, kelmadi ${absent}, hali vaqti emas ${waiting}`}>
                <i style={{ width: pct(came - late), background: ON_TIME }} />
                <i className="bg-amber-400" style={{ width: pct(late) }} />
                <i className="bg-red-400" style={{ width: pct(absent) }} />
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-600">
                <li className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: ON_TIME }} />Vaqtida <b className="tabular-nums text-gray-900">{came - late}</b></li>
                <li className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-amber-400" />Kech qoldi <b className="tabular-nums text-gray-900">{late}</b></li>
                <li className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-red-400" />Kelmadi <b className="tabular-nums text-gray-900">{absent}</b></li>
                {waiting > 0 && <li className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-gray-300" />Smenasi hali boşlanmagan <b className="tabular-nums text-gray-900">{waiting}</b></li>}
              </ul>
              {offNote && <p className="mt-2 text-xs text-gray-500">Bundan taşqari {offNote}.</p>}

              {(data.attendance.late.length > 0 || data.attendance.absent.length > 0) && (
                <div className="mt-5 grid gap-5 border-t border-gray-100 pt-4 sm:grid-cols-2">
                  {data.attendance.late.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-amber-700">Kech qolganlar</h3>
                      <ul className="divide-y divide-gray-100">
                        {data.attendance.late.map((p) => <Person key={p.employeeId} p={p} right={`${lateText(p.lateMin ?? 0)}, ${time(p.checkInAt)} da`} />)}
                      </ul>
                    </div>
                  )}
                  {data.attendance.absent.length > 0 && (
                    <div>
                      <h3 className="text-sm font-semibold text-red-700">Kelmaganlar</h3>
                      <ul className="divide-y divide-gray-100">
                        {data.attendance.absent.map((p) => <Person key={p.employeeId} p={p} right={p.startTime ? `smena ${p.startTime}` : ""} />)}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>

        <div className="space-y-4">
          <section className={`${card} p-5`} aria-labelledby="hr-todo">
            <h2 id="hr-todo" className="text-base font-semibold text-gray-900">Bajariş kerak</h2>
            {todo.length === 0 ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-gray-600"><CheckCircle2 size={18} style={{ color: ON_TIME }} />Kutilayotgan iş yöq.</p>
            ) : (
              <ul className="mt-2 -mx-2">
                {todo.map((t) => (
                  <li key={t.label}>
                    <Link to={hrPath(t.to)} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-gray-50">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700">{t.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-gray-900">{t.label}</span>
                        <span className="block text-xs text-gray-500">{t.hint}</span>
                      </span>
                      <span className="text-lg font-semibold tabular-nums text-gray-900">{t.n}</span>
                      <ChevronRight size={16} className="text-gray-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {soon.length > 0 && (
            <section className={`${card} p-5`} aria-labelledby="hr-soon">
              <h2 id="hr-soon" className="text-base font-semibold text-gray-900">Yaqin 7 kun</h2>
              <ul className="mt-2 divide-y divide-gray-100">
                {soon.map((item) => {
                  const body = (
                    <>
                      <span className="shrink-0">{item.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900">{item.name}</span>
                        <span className="block truncate text-xs text-gray-500">{item.note}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-gray-600">{item.right}</span>
                    </>
                  );
                  return (
                    <li key={item.key}>
                      {item.to
                        ? <Link to={hrPath(item.to)} className="flex items-center gap-3 py-2.5 hover:opacity-80">{body}</Link>
                        : <div className="flex items-center gap-3 py-2.5">{body}</div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
