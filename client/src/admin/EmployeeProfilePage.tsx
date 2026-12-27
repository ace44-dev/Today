import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import ExamAccessCard from "./ExamAccessCard";
import FaceReferenceCard from "./FaceReferenceCard";
import { ArrowLeft, Banknote, CalendarCheck, ClipboardCheck, Pencil, Phone, Star, UserRound } from "lucide-react";
import StaffRatingsCard from "./StaffRatingsCard";
import {
  getEmployee, getEmployeeExamRating, getEmployeeMonth, getHrStructure, getProbation, levelLabel, listEmployeeExams, listTestResults,
  type EmployeeCard, type ExamRatingRow, type EmployeeExam, type EmployeeMonth, type HrDepartment, type ProbationOverview, type TestResult,
} from "../services/hrApi";
import { displayPhone, telHref } from "../lib/phone";
import { hrPath } from "../services/subdomains";
import EmployeeDialog from "./EmployeeDialog";
import { STATUS_LABEL, STATUS_STYLE } from "./employeeStatus";
import ProbationPanel from "./ProbationPanel";
import { ErrorNote } from "./studentUi";
import { Badge, money, secondaryButton } from "./ui";
import { minutesText } from "../lib/duration";

type Tab = "general" | "pay" | "attendance" | "tests" | "ratings";
const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: "general", label: "Umumiy", icon: <UserRound size={16} /> },
  { id: "pay", label: "Sinov va oylik", icon: <Banknote size={16} /> },
  { id: "attendance", label: "Davomat", icon: <CalendarCheck size={16} /> },
  { id: "tests", label: "Testlar", icon: <ClipboardCheck size={16} /> },
  { id: "ratings", label: "Baholar", icon: <Star size={16} /> },
];
const card = "rounded-2xl border border-gray-200 bg-white";
const PAY_SUFFIX = { monthly: "/ oy", daily: "/ kun", hourly: "/ soat" } as const;
const GENDER = { male: "Erkak", female: "Ayol" } as const;
const fmtDate = (iso: string | null) => (iso ? iso.split("-").reverse().join(".") : "—");
const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Tashkent" }) : "—");
const hours = (min: number) => `${Math.floor(min / 60)} s ${min % 60} daq`;
const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentyabr", "Oktyabr", "Noyabr", "Dekabr"];
const monthTitle = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
const shiftMonth = (month: string, delta: number) => {
  const d = new Date(`${month}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + delta); return d.toISOString().slice(0, 7);
};

function Field({ label, children }: { label: string; children?: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-gray-900">{children || <span className="text-gray-400">—</span>}</dd>
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className={`${card} p-5`}><h3 className="mb-4 text-sm font-bold text-gray-900">{title}</h3>{children}</section>;
}
function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: string }) {
  return (
    <div className={`${card} p-4`}>
      <p className="text-xs font-semibold text-gray-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone ?? "text-gray-900"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

/** HR: xodimning to'liq kartasi (o'quvchi kartasi kabi): umumiy, sinov va oylik, davomat, testlar. */
export default function EmployeeProfilePage() {
  const id = Number(useParams().id);
  const [employee, setEmployee] = useState<EmployeeCard | null>(null);
  const [probation, setProbation] = useState<ProbationOverview | null>(null);
  const [structure, setStructure] = useState<HrDepartment[]>([]);
  const [tab, setTab] = useState<Tab>("general");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [emp, prob, st] = await Promise.all([getEmployee(id), getProbation(id), getHrStructure()]);
      setEmployee(emp); setProbation(prob); setStructure(st); setError("");
    } catch (err) { setError((err as Error).message); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  const back = <Link to={hrPath("/employees")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 hover:text-gray-900"><ArrowLeft size={16} />Xodimlar</Link>;
  if (!employee) return <div className="space-y-4">{back}{error ? <ErrorNote message={error} /> : <p className="py-12 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p>}</div>;

  const initials = `${employee.lastName.charAt(0)}${employee.firstName.charAt(0)}`.toUpperCase();
  const lastTest = probation?.tests[0] ?? null;
  const round = probation?.rounds.find((r) => r.status === "active") ?? null;
  const paidDays = round && probation ? probation.payments.filter((p) => p.probationId === round.id).length : 0;
  const monthly = probation?.effective.monthlySalary.value ?? (employee.payAmount || null);

  return (
    <div className="space-y-5">
      {back}
      <ErrorNote message={error} />

      <section className={`${card} flex flex-wrap items-center gap-4 p-5`}>
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-green-600 text-xl font-bold text-white" aria-hidden="true">{initials}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900">{employee.fullName}</h2>
            <Badge className={STATUS_STYLE[employee.status]}>{STATUS_LABEL[employee.status]}</Badge>
          </div>
          <p className="mt-1 text-sm text-gray-600">{[employee.positionName, employee.departmentName, employee.filialName ?? "Markaz"].filter(Boolean).join(" · ")}</p>
          {employee.phone && <a className="mt-2 inline-flex items-center gap-1.5 text-sm text-green-700 hover:underline" href={telHref(employee.phone)}><Phone size={14} />{displayPhone(employee.phone)}</a>}
        </div>
        <button type="button" className={secondaryButton} onClick={() => setEditing(true)}><Pencil size={15} />Tahrirlaş</button>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Oylik" value={monthly ? money(monthly) : "—"} hint={monthly ? PAY_SUFFIX[employee.payType] : "Sozlanmagan"} />
        <Stat label="Sinov" value={round ? `${paidDays}/${round.days} kun` : employee.status === "probation" ? "Boşlanmagan" : "—"} hint={round ? `${round.round}-davr` : undefined} />
        <Stat label="Oxirgi test" value={lastTest ? `${lastTest.percent}%` : "—"} hint={lastTest ? `${lastTest.level ? levelLabel(lastTest.level) + " · " : ""}${lastTest.finishedAt.slice(0, 10)}` : "Topşirmagan"} tone={lastTest && !lastTest.passed ? "text-red-600" : undefined} />
        <Stat label="Ishga kirgan" value={fmtDate(employee.hireDate)} />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Xodim kartasi bölimlari">
        {TABS.map((item) => (
          <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} onClick={() => setTab(item.id)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-sm font-semibold transition ${tab === item.id ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"}`}>
            {item.icon}{item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "general" && <General e={employee} monthly={monthly} />}
        {tab === "pay" && <div className={`${card} p-5`}><ProbationPanel employeeId={id} onChanged={() => void load()} /></div>}
        {tab === "attendance" && <><FaceReferenceCard employeeId={id} hasFace={!!employee.hasFace} samples={employee.faceSamples ?? 0} source={employee.faceSource} onChanged={() => void load()} /><Attendance employeeId={id} /></>}
        {tab === "ratings" && <StaffRatingsCard userId={employee.userId ?? null} />}
        {tab === "tests" && <><ExamAccessCard employeeId={id} /><Tests employeeId={id} /><ExamResults employeeId={id} /></>}
      </div>

      {editing && (
        <EmployeeDialog employeeId={id} structure={structure} onStructureChange={() => getHrStructure().then(setStructure).catch(() => undefined)}
          onClose={() => setEditing(false)} onSaved={() => { setEditing(false); void load(); }} onChanged={() => void load()} />
      )}
    </div>
  );
}

function General({ e, monthly }: { e: EmployeeCard; monthly: number | null }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Şaxsiy ma’lumotlar">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Familiya">{e.lastName}</Field><Field label="Ism">{e.firstName}</Field>
          <Field label="Sharif">{e.middleName}</Field><Field label="Tug‘ilgan sana">{fmtDate(e.birthDate)}</Field>
          <Field label="Jins">{e.gender ? GENDER[e.gender] : null}</Field><Field label="Elektron poçta">{e.email}</Field>
          <Field label="Pasport">{e.passportSeries}</Field><Field label="PINFL">{e.pinfl}</Field>
          <Field label="Yaşaş manzili">{e.address}</Field><Field label="Ma’lumoti">{e.education}</Field>
          <Field label="Yaqin kişi">{[e.emergencyName, e.emergencyPhone].filter(Boolean).join(" · ")}</Field>
        </dl>
      </Section>
      <Section title="Iş ma’lumotlari">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Filial">{e.filialName ?? "Markaz"}</Field><Field label="Bölim">{e.departmentName}</Field>
          <Field label="Lavozim">{e.positionName}</Field><Field label="Smena">{e.shiftName}</Field>
          <Field label="Ishga kirgan">{fmtDate(e.hireDate)}</Field>
          <Field label="Oylik">{monthly ? `${money(monthly)} ${PAY_SUFFIX[e.payType]}` : null}</Field>
          <Field label="Tizim hisobi">{e.userName}</Field>
          {e.status === "dismissed" && <><Field label="Ketgan sana">{fmtDate(e.dismissedAt)}</Field><Field label="Ketiş sababi">{e.dismissedReason}</Field></>}
        </dl>
        {e.notes && <div className="mt-4 border-t border-gray-100 pt-4"><Field label="Izoh">{e.notes}</Field></div>}
      </Section>
    </div>
  );
}

function Attendance({ employeeId }: { employeeId: number }) {
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData] = useState<EmployeeMonth | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    setData(null);
    getEmployeeMonth(employeeId, month).then((d) => { setData(d); setError(""); }).catch((err: Error) => setError(err.message));
  }, [employeeId, month]);
  const todayMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-bold text-gray-900">{monthTitle(month)}</h3>
        <div className="flex gap-2">
          <button type="button" className={secondaryButton} onClick={() => setMonth((m) => shiftMonth(m, -1))}>Oldingi</button>
          <button type="button" className={secondaryButton} disabled={month >= todayMonth} onClick={() => setMonth((m) => shiftMonth(m, 1))}>Keyingi</button>
        </div>
      </div>
      <ErrorNote message={error} />
      {!data ? !error && <p className="py-8 text-center text-sm text-gray-500">Yuklanmoqda…</p> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Kelgan kunlar" value={data.summary.plannedDays ? `${data.summary.presentDays}/${data.summary.plannedDays}` : data.summary.presentDays} hint={data.summary.plannedDays ? undefined : "Smena belgilanmagan"} />
            <Stat label="Kech qolgan" value={data.summary.lateDays} hint={data.summary.lateMinutes ? minutesText(data.summary.lateMinutes) : undefined} tone={data.summary.lateDays ? "text-amber-600" : undefined} />
            <Stat label="Kelmagan" value={data.summary.absentDays} tone={data.summary.absentDays ? "text-red-600" : undefined} />
            <Stat label="Jami ish vaqti" value={hours(data.summary.workedMinutes)} />
          </div>
          {data.days.length === 0 ? <p className={`${card} px-4 py-10 text-center text-sm text-gray-500`}>Bu oyda davomat yozuvi yöq.</p> : (
            <div className={`${card} overflow-x-auto`}>
              <table className="min-w-full text-sm">
                <thead><tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                  {["Sana", "Kiriş", "Çiqiş", "Ish vaqti", "Kechikiş", "Belgi"].map((h) => <th key={h} className="px-4 py-2.5 font-medium">{h}</th>)}
                </tr></thead>
                <tbody>
                  {data.days.map((d) => (
                    <tr key={d.date} className="border-b border-gray-50 last:border-0">
                      <td className="px-4 py-2.5 font-medium text-gray-900">{fmtDate(d.date)}</td>
                      <td className="px-4 py-2.5 tabular-nums">{clock(d.checkInAt)}</td>
                      <td className="px-4 py-2.5 tabular-nums">{clock(d.checkOutAt)}</td>
                      <td className="px-4 py-2.5 text-gray-600">{d.workedMin ? hours(d.workedMin) : "—"}</td>
                      <td className="px-4 py-2.5">{d.lateMin ? <span className="font-semibold text-amber-600">{minutesText(d.lateMin)}</span> : "—"}</td>
                      <td className="px-4 py-2.5 text-xs text-gray-500">{d.reviewStatus === "rejected" ? <Badge className="bg-red-50 text-red-700">Rad etilgan</Badge> : d.flags.includes("manual") ? "Qo‘lda" : d.flags.includes("outside_radius") ? "Radiusdan tashqari" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function ExamResults({ employeeId }: { employeeId: number }) {
  const [rows, setRows] = useState<EmployeeExam[]>([]);
  const [rating, setRating] = useState<{ item: ExamRatingRow | null; of: number } | null>(null);
  useEffect(() => {
    listEmployeeExams(employeeId).then(setRows).catch(() => setRows([]));
    getEmployeeExamRating(employeeId).then(setRating).catch(() => setRating(null));
  }, [employeeId]);
  if (rows.length === 0 && !rating?.item) return null;
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-sm font-semibold text-gray-700">Oylik fan imtihonlari</h3>
      {rating?.item && (
        <p className="mb-2 text-sm text-gray-700">
          Reyting: <b>{rating.item.rank}-örin</b> ({rating.of} xodim içida) · örtaça <b>{rating.item.average} %</b> · {rating.item.exams} ta imtihon
          {rating.item.missed > 0 && <span className="text-red-600"> · {rating.item.missed} tasiga kirmagan</span>}
        </p>
      )}
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id} className={`${card} px-4 py-3 text-sm`}>
            <div className="flex flex-wrap items-center gap-3">
              <b className="text-lg text-gray-900">{r.score} / {r.maxScore}</b>
              {r.maxScore > 0 && <span className="text-gray-500">{Math.round((r.score / r.maxScore) * 100)}%</span>}
              {r.level && <span title={`${r.level.scale}: ${r.level.points}`} className="whitespace-nowrap rounded-full bg-green-50 px-3 py-1.5 text-xs font-semibold text-green-700">Daraja: {r.level.level} · {r.level.scale}</span>}
              {r.needsGrading && <Badge className="bg-blue-50 text-blue-700">Baholanmoqda</Badge>}
              <span className="text-gray-600">{r.title} · {r.subject}</span>
              <span className="ml-auto text-xs text-gray-400">{r.submittedAt.slice(0, 10)}</span>
            </div>
            {r.sections.length > 0 && <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">{r.sections.map((s) => <span key={s.sectionId}>{s.title || s.skill}: {s.score}/{s.max}</span>)}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tests({ employeeId }: { employeeId: number }) {
  const [rows, setRows] = useState<TestResult[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => { listTestResults(employeeId).then(setRows).catch((err: Error) => setError(err.message)); }, [employeeId]);
  if (error) return <ErrorNote message={error} />;
  if (!rows) return <p className="py-8 text-center text-sm text-gray-500">Yuklanmoqda…</p>;
  if (rows.length === 0) return <p className={`${card} px-4 py-10 text-center text-sm text-gray-500`}>Xodim hali test topşirmagan.</p>;
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.id} className={`${card} flex flex-wrap items-center gap-3 px-4 py-3 text-sm`}>
          <b className={`text-lg ${r.passed ? "text-green-700" : "text-red-600"}`}>{r.percent}%</b>
          <span className="text-gray-500">{r.correct}/{r.total} to‘g‘ri</span>
          {r.level && <Badge className="bg-blue-50 text-blue-700">{levelLabel(r.level)}</Badge>}
          <Badge className={r.passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}>{r.passed ? "O‘tdi" : "O‘tmadi"}</Badge>
          <span className="text-gray-600">{r.kind === "probation" ? "Yakuniy test" : r.kind === "assigned" ? "Tayinlangan imtihon" : "Davriy test"}</span>
          <span className="ml-auto text-xs text-gray-400">{r.finishedAt.slice(0, 10)}</span>
        </li>
      ))}
    </ul>
  );
}
