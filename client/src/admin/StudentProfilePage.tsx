import { displayPhone, telHref } from "../lib/phone";
import { levelName } from "../qabul/levels";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CalendarCheck,
  ClipboardList,
  CreditCard,
  GraduationCap,
  Phone,
  Target,
  UserRound,
  UsersRound,
  Wallet,
} from "lucide-react";
import JourneyTimeline from "./JourneyTimeline";
import StudentAccountCard from "./StudentAccountCard";
import { getUserRole } from "../services/auth";
import { getStudentProfile, type GroupSlot, type ProfileLesson, type StudentProfile } from "../services/api";
import { panelPath } from "../services/subdomains";
import { ErrorNote, formatDate, StatusBadge } from "./studentUi";
import CompletenessBadge from "./CompletenessBadge";
import { Badge, EmptyState, money } from "./ui";

type Tab = "general" | "exams" | "journal" | "groups" | "payments";

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: "general", label: "Umumiy", icon: <UserRound size={16} /> },
  { id: "exams", label: "Imtihonlar", icon: <ClipboardList size={16} /> },
  { id: "journal", label: "Davomat va baholar", icon: <CalendarCheck size={16} /> },
  { id: "groups", label: "Guruh va jadval", icon: <UsersRound size={16} /> },
  { id: "payments", label: "To‘lovlar", icon: <Wallet size={16} /> },
];

const WEEK = ["Dushanba", "Seshanba", "Chorshanba", "Payshanba", "Juma", "Shanba", "Yakshanba"];
const WEEK_SHORT = ["Du", "Se", "Chor", "Pay", "Ju", "Sha", "Yak"];
const METHODS = { cash: "Naqd", card: "Karta", transfer: "O‘tkazma" } as const;

/** YYYY-MM-DD → KK.OO.YYYY (vaqt zonasiga bog'liq emas). */
const day = (iso: string) => iso.slice(0, 10).split("-").reverse().join(".");
const percent = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);

const GRADE_STYLE: Record<number, string> = {
  5: "bg-green-100 text-green-800",
  4: "bg-green-50 text-green-700",
  3: "bg-amber-100 text-amber-800",
  2: "bg-red-100 text-red-700",
  1: "bg-red-100 text-red-700",
};

function Grade({ value }: { value: number | null }) {
  if (value === null) return <span className="text-gray-300">—</span>;
  return <span className={`inline-flex h-7 w-7 items-center justify-center rounded-lg text-sm font-bold ${GRADE_STYLE[value] ?? "bg-gray-100 text-gray-700"}`}>{value}</span>;
}

const ATTENDANCE: Record<ProfileLesson["attendance"], { label: string; className: string }> = {
  present: { label: "Keldi", className: "bg-green-100 text-green-800" },
  late: { label: "Kechikdi", className: "bg-amber-100 text-amber-800" },
  absent: { label: "Kelmadi", className: "bg-red-100 text-red-700" },
};

const card = "rounded-2xl border border-gray-200 bg-white";

function Bar({ value, tone = "green" }: { value: number; tone?: "green" | "amber" | "red" }) {
  const color = { green: "bg-green-500", amber: "bg-amber-500", red: "bg-red-500" }[tone];
  return (
    <div className="h-2 overflow-hidden rounded-full bg-gray-100" role="presentation">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
    </div>
  );
}

const toneOf = (value: number) => (value >= 70 ? "green" : value >= 40 ? "amber" : "red");

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
      <dd className="mt-1 break-words text-sm text-gray-900">{children || <span className="text-gray-400">—</span>}</dd>
    </div>
  );
}

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section className={`${card} p-5`}>
      <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900">
        <span className="text-gray-400">{icon}</span>
        {title}
      </h3>
      {children}
    </section>
  );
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

/* ---------- Tablar ---------- */

/** Asosiy va qo'shimcha raqamlar (eski yozuvlarda faqat `phone2`). */
function PhoneLinks({ main, extra }: { main: string; extra?: string[] }) {
  const numbers = [main, ...(extra ?? [])].filter(Boolean);
  if (numbers.length === 0) return null;
  return <span className="flex flex-col gap-0.5">{numbers.map((phone) => <a key={phone} className="text-green-700 hover:underline" href={telHref(phone)}>{displayPhone(phone)}</a>)}</span>;
}

function General({ data }: { data: StudentProfile }) {
  const s = data.student;
  const address = [s.district, s.mahalla, s.street, s.houseNo && `${s.houseNo}-uy`].filter(Boolean).join(", ");
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Section title="Shaxsiy ma’lumotlar" icon={<UserRound size={16} />}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Tug‘ilgan sana">{s.birthDate && day(s.birthDate)}</Field>
          <Field label="Sinf">{s.grade}</Field>
          <Field label={s.grade === "Talaba" ? "Universitet" : "Maktab"}>{s.school}</Field>
          {s.grade === "Talaba" && <Field label="Fakultet">{s.faculty}</Field>}
          <Field label="Ta’lim tili">{s.medium}</Field>
          <div className="sm:col-span-2"><Field label="Manzil">{address}</Field></div>
        </dl>
      </Section>

      <Section title="Ota-ona" icon={<Phone size={16} />}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Otasi">{s.fatherName}</Field>
          <Field label="Otasining ish joyi">{s.fatherJob}</Field>
          <Field label="Otasining telefoni"><PhoneLinks main={s.fatherPhone} extra={s.extraPhones?.father} /></Field>
          <Field label="Onasi">{s.motherName}</Field>
          <Field label="Onasining ish joyi">{s.motherJob}</Field>
          <Field label="Onasining telefoni"><PhoneLinks main={s.motherPhone} extra={s.extraPhones?.mother} /></Field>
          <Field label="O‘quvchi telefoni"><PhoneLinks main={s.phone1} extra={s.extraPhones?.student?.length ? s.extraPhones.student : s.phone2 ? [s.phone2] : []} /></Field>
        </dl>
      </Section>

      <Section title="O‘qish maqsadi" icon={<Target size={16} />}>
        <dl className="grid gap-4 sm:grid-cols-2">
          {s.courses?.length > 0 && (
            <div className="sm:col-span-2">
              <Field label="Kurslar">
                <span className="flex flex-wrap gap-1.5">
                  {s.courses.map((course) => <span key={course} className="rounded-lg bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-800">{course}</span>)}
                </span>
              </Field>
            </div>
          )}
          <div className="sm:col-span-2">
            <Field label="Imtihon fanlari">
              {s.subjects.length > 0 && (
                <span className="flex flex-wrap gap-1.5">
                  {s.subjects.map((subject) => <span key={subject} className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">{subject}</span>)}
                </span>
              )}
            </Field>
          </div>
          {s.goal && <Field label="Maqsad">{s.goal}</Field>}
          <Field label="Bizni qayerdan bildi">{s.source}</Field>
          <Field label="Aytgan CEFR darajasi">{s.claimedCefr}</Field>
          <Field label="Qulay dars vaqtlari">{s.preferredTimes.length > 0 && s.preferredTimes.join(", ")}</Field>
        </dl>
      </Section>

      <Section title="Ro‘yxat" icon={<ClipboardList size={16} />}>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Field label="Anketa to‘liqligi"><CompletenessBadge value={s.completeness} /></Field>
          <Field label="Ro‘yxatdan o‘tgan">{formatDate(s.createdAt)}</Field>
          <Field label="Kim ro‘yxatga oldi">{s.registeredByName}</Field>
          <Field label="Imtihon holati">{{ waiting: "Kutmoqda", in_progress: "Jarayonda", completed: "Tugatgan" }[s.examStatus]}</Field>
          <Field label="Psixologik so‘rovnoma">{s.psychSubmitted ? "Topshirgan" : "Topshirmagan"}</Field>
        </dl>
      </Section>

      {data.psychReport && <PsychSection report={data.psychReport} />}
    </div>
  );
}

const PSYCH_TITLES = { family: "Oila va uy sharoiti", study: "O‘qish odatlari", character: "Xarakter va muloqot" } as const;

function PsychSection({ report }: { report: NonNullable<StudentProfile["psychReport"]> }) {
  const flagged = report.answers.filter((item) => item.flag).length;
  return (
    <Section title="Psixologik so‘rovnoma natijasi" icon={<ClipboardList size={16} />}>
      <p className="mb-4 text-xs text-gray-500">
        {formatDate(report.finishedAt)} · {report.answers.length} ta javob ·{" "}
        {flagged > 0 ? <strong className="text-amber-700">{flagged} ta javob e’tibor talab qiladi</strong> : "e’tibor talab qiladigan javob yo‘q"}.
        Bu tashxis emas — suhbat uchun ishora.
      </p>
      <div className="space-y-5">
        {(Object.keys(PSYCH_TITLES) as (keyof typeof PSYCH_TITLES)[]).map((category) => {
          const rows = report.answers.filter((item) => item.category === category);
          if (rows.length === 0) return null;
          return (
            <div key={category}>
              <h4 className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">{PSYCH_TITLES[category]}</h4>
              <ul className="space-y-2">
                {rows.map((item) => (
                  <li key={item.key} className={`rounded-lg border px-3 py-2 text-sm ${item.flag ? "border-amber-300 bg-amber-50" : "border-gray-100 bg-gray-50"}`}>
                    <p className="text-gray-600">{item.prompt}</p>
                    <p className={`mt-0.5 font-semibold ${item.flag ? "text-amber-800" : "text-gray-900"}`}>{item.flag && "⚑ "}{item.answer}</p>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Exams({ data }: { data: StudentProfile }) {
  const { testResults, cefrOutcome } = data.student;
  if (!testResults.length && !cefrOutcome) {
    return <div className={card}><EmptyState icon={<ClipboardList size={40} />} title="Imtihon natijasi yo‘q" text="O‘quvchi hali test topshirmagan." /></div>;
  }
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {testResults.map((result) => {
          const score = percent(result.score, result.total);
          const analysis = result.analysis;
          return (
            <section key={result.subject + result.completed_at} className={`${card} space-y-4 p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-gray-900">{result.subject}</h3>
                  <p className="text-xs text-gray-500">{formatDate(result.completed_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {result.confirmed === false && <Badge className="bg-amber-100 text-amber-800">Tekshiruvda</Badge>}
                  <Badge className="bg-green-100 text-green-800">{levelName(result.subject, result.reached_level)}</Badge>
                </div>
              </div>
              <div>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="text-gray-600">To‘g‘ri javoblar</span>
                  <span className="font-bold text-gray-900">{result.score} / {result.total} <span className="font-medium text-gray-500">({score}%)</span></span>
                </div>
                <Bar value={score} tone={toneOf(score)} />
              </div>
              {analysis && analysis.levels.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Daraja bo‘yicha</p>
                  <div className="space-y-2">
                    {analysis.levels.map((level) => {
                      const value = percent(level.correct, level.total);
                      return (
                        <div key={level.level} className="grid grid-cols-[72px_minmax(0,1fr)_56px] items-center gap-3 text-sm">
                          <span className="text-gray-700">{level.level}-daraja</span>
                          <Bar value={value} tone={toneOf(value)} />
                          <span className="text-right text-xs text-gray-600">{level.correct}/{level.total}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {analysis && analysis.topics.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Mavzular bo‘yicha</p>
                  <div className="space-y-2">
                    {analysis.topics.map((topic) => {
                      const value = percent(topic.correct, topic.total);
                      return (
                        <div key={topic.topic} className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)_48px] items-center gap-3 text-sm">
                          <span className="truncate text-gray-700" title={topic.topic}>{topic.topic}</span>
                          <Bar value={value} tone={toneOf(value)} />
                          <span className="text-right text-xs text-gray-600">{topic.correct}/{topic.total}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              {analysis && analysis.wrong.length > 0 && (
                <p className="text-xs text-gray-500">Xato qilingan savollar: <b className="text-gray-700">{analysis.wrong.length}</b> ta</p>
              )}
            </section>
          );
        })}
      </div>

      {cefrOutcome && (
        <Section title="CEFR skill testi" icon={<GraduationCap size={16} />}>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-gray-600">Aytilgan daraja:</span>
            <Badge className="bg-gray-100 text-gray-800">{cefrOutcome.claimed}</Badge>
            <Badge className={cefrOutcome.confirmed ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"}>{cefrOutcome.confirmed ? "Tasdiqlandi" : "Tasdiqlanmadi"}</Badge>
            <span className="text-xs text-gray-500">{formatDate(cefrOutcome.finishedAt)}</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {cefrOutcome.skills.map((skill) => {
              const value = percent(skill.correct, skill.total);
              return (
                <div key={skill.skill}>
                  <div className="mb-1.5 flex items-baseline justify-between text-sm">
                    <span className="text-gray-700">{skill.skill === "listening" ? "Tinglab tushunish" : "O‘qib tushunish"}</span>
                    <span className="font-bold text-gray-900">{skill.correct}/{skill.total} <span className="font-medium text-gray-500">({value}%)</span></span>
                  </div>
                  <Bar value={value} tone={value >= 60 ? "green" : "red"} />
                </div>
              );
            })}
          </div>
        </Section>
      )}
    </div>
  );
}

function Journal({ data }: { data: StudentProfile }) {
  const { attendance, lessons } = data;
  const avg = (value: number | null) => (value === null ? "—" : value.toFixed(1));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat label="Darslar" value={attendance.lessons} />
        <Stat label="Keldi" value={attendance.present} tone="text-green-700" />
        <Stat label="Kechikdi" value={attendance.late} tone="text-amber-700" />
        <Stat label="Kelmadi" value={attendance.absent} tone={attendance.absent ? "text-red-600" : undefined} />
        <Stat label="O‘rtacha dars bahosi" value={avg(attendance.averages.lesson)} />
        <Stat label="O‘rtacha uy vazifasi" value={avg(attendance.averages.homework)} />
        <Stat label="O‘rtacha xulq" value={avg(attendance.averages.conduct)} />
      </div>
      <div className={`${card} overflow-hidden`}>
        {lessons.length === 0 ? (
          <EmptyState icon={<CalendarCheck size={40} />} title="Jurnal yozuvi yo‘q" text="O‘qituvchi hali bu o‘quvchiga baho yoki davomat qo‘ymagan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">Sana</th>
                  <th className="px-3 py-3">Guruh</th>
                  <th className="px-3 py-3">Mavzu</th>
                  <th className="px-3 py-3">Davomat</th>
                  <th className="px-3 py-3 text-center">Dars</th>
                  <th className="px-3 py-3 text-center">Uy vazifasi</th>
                  <th className="px-3 py-3 text-center">Xulq</th>
                  <th className="px-5 py-3">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lessons.map((lesson) => (
                  <tr key={lesson.date + lesson.groupName}>
                    <td className="whitespace-nowrap px-5 py-3 font-semibold text-gray-900">{day(lesson.date)}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-gray-700">{lesson.groupName}</td>
                    <td className="max-w-[240px] px-3 py-3 text-gray-700"><span className="line-clamp-2">{lesson.topic}</span></td>
                    <td className="px-3 py-3"><Badge className={ATTENDANCE[lesson.attendance].className}>{ATTENDANCE[lesson.attendance].label}</Badge></td>
                    <td className="px-3 py-3 text-center"><Grade value={lesson.lessonGrade} /></td>
                    <td className="px-3 py-3 text-center"><Grade value={lesson.homeworkGrade} /></td>
                    <td className="px-3 py-3 text-center"><Grade value={lesson.conductGrade} /></td>
                    <td className="max-w-[220px] px-5 py-3 text-gray-600">{lesson.note || <span className="text-gray-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Faol guruhlarning haftalik jadvali: har kun uchun darslar vaqt bo'yicha. */
function Timetable({ groups }: { groups: StudentProfile["groups"] }) {
  const slots: Array<GroupSlot & { group: string; room: string | null }> = groups
    .filter((group) => group.isActive)
    .flatMap((group) => group.schedule.map((slot) => ({ ...slot, group: group.name, room: group.roomName })));
  const days = WEEK.map((name, index) => ({
    name,
    short: WEEK_SHORT[index],
    items: slots.filter((slot) => slot.day_of_week === index + 1).sort((a, b) => a.start_time.localeCompare(b.start_time)),
  }));
  const today = (new Date().getDay() + 6) % 7;
  return (
    <section className={`${card} p-5`}>
      <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-gray-900"><span className="text-gray-400"><CalendarCheck size={16} /></span>Haftalik dars jadvali</h3>
      {slots.length === 0 ? (
        <p className="text-sm text-gray-500">Jadval belgilanmagan.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
          {days.map((d, index) => (
            <div key={d.name} className={`min-h-[96px] rounded-xl border p-3 ${index === today ? "border-green-500 bg-green-50" : "border-gray-200 bg-gray-50"}`}>
              <p className="text-xs font-bold uppercase tracking-wide text-gray-500"><span className="lg:hidden">{d.name}</span><span className="hidden lg:inline">{d.short}</span></p>
              {d.items.length === 0 ? (
                <p className="mt-2 text-xs text-gray-300">Dars yo‘q</p>
              ) : (
                d.items.map((item) => (
                  <div key={item.group + item.start_time} className="mt-2 rounded-lg bg-white px-2.5 py-2 text-xs shadow-sm">
                    <b className="block text-gray-900">{item.start_time}–{item.end_time}</b>
                    <span className="block truncate text-gray-600" title={item.group}>{item.group}</span>
                    {item.room && <span className="block truncate text-gray-400">{item.room}</span>}
                  </div>
                ))
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Groups({ data }: { data: StudentProfile }) {
  if (!data.groups.length) {
    return <div className={card}><EmptyState icon={<UsersRound size={40} />} title="Guruhga biriktirilmagan" text="Qabul sahifasidan o‘quvchini mos guruhga qo‘shing." /></div>;
  }
  return (
    <div className="space-y-4">
      <Timetable groups={data.groups} />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data.groups.map((group) => (
          <section key={group.id} className={`${card} p-5 ${group.isActive ? "" : "opacity-70"}`}>
            <div className="mb-4 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-base font-bold text-gray-900">{group.name}</h3>
                <p className="text-xs text-gray-500">{group.subject} · {levelName(group.subject, group.level)}</p>
              </div>
              {!group.isActive && <Badge className="bg-gray-100 text-gray-600">Yopilgan</Badge>}
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Field label="O‘qituvchi">{group.teacherName}</Field>
              <Field label="Sinf">{group.roomName}</Field>
              <Field label="Oylik narx">{group.monthlyFee > 0 && money(group.monthlyFee)}</Field>
              <Field label="Qo‘shilgan">{day(group.joinedAt)}</Field>
              <div className="sm:col-span-2">
                <Field label="Dars kunlari">
                  {group.schedule.length > 0 && (
                    <span className="flex flex-wrap gap-1.5">
                      {[...group.schedule].sort((a, b) => a.day_of_week - b.day_of_week).map((slot) => (
                        <span key={slot.day_of_week} className="whitespace-nowrap rounded-lg bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700">
                          {WEEK_SHORT[slot.day_of_week - 1]} {slot.start_time}–{slot.end_time}
                        </span>
                      ))}
                    </span>
                  )}
                </Field>
              </div>
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}

function Payments({ data }: { data: StudentProfile }) {
  const { finance, payments } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Oylik to‘lov" value={money(finance.monthly)} />
        <Stat label="Hisoblangan" value={money(finance.expected)} />
        <Stat label="To‘langan" value={money(finance.paid)} tone="text-green-700" />
        <Stat label="Qarz" value={money(finance.debt)} tone={finance.debt > 0 ? "text-red-600" : "text-green-700"} />
      </div>
      <div className={`${card} overflow-hidden`}>
        {payments.length === 0 ? (
          <EmptyState icon={<CreditCard size={40} />} title="To‘lov yo‘q" text="Bu o‘quvchi hali to‘lov qilmagan." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3">Sana</th>
                  <th className="px-3 py-3">Guruh</th>
                  <th className="px-3 py-3">Usul</th>
                  <th className="px-3 py-3 text-right">Summa</th>
                  <th className="px-5 py-3">Izoh</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="whitespace-nowrap px-5 py-3 font-semibold text-gray-900">{day(payment.paidAt)}</td>
                    <td className="px-3 py-3 text-gray-700">{payment.groupName ?? "—"}</td>
                    <td className="px-3 py-3 text-gray-700">{METHODS[payment.method]}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-gray-900">{money(payment.amount)}</td>
                    <td className="px-5 py-3 text-gray-600">{payment.note || <span className="text-gray-300">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- Sahifa ---------- */

export default function StudentProfilePage() {
  const { id = "" } = useParams();
  const [data, setData] = useState<StudentProfile | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("general");

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    getStudentProfile(id)
      .then((profile) => active && setData(profile))
      .catch((cause) => active && setError(cause instanceof Error ? cause.message : "O‘quvchi kartasini yuklab bo‘lmadi."));
    return () => {
      active = false;
    };
  }, [id]);

  const back = (
    <Link to={panelPath("/admin/students")} className="inline-flex items-center gap-1.5 text-sm font-semibold text-gray-600 transition hover:text-green-700">
      <ArrowLeft size={16} /> O‘quvchilar
    </Link>
  );

  if (error) {
    return <div className="space-y-4">{back}<ErrorNote message={error} /></div>;
  }
  if (!data) {
    return <div className="space-y-4">{back}<p className="py-12 text-center text-sm text-gray-500" role="status">Yuklanmoqda…</p></div>;
  }

  const { student, attendance, finance } = data;
  const initials = student.fullName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const best = student.testResults.reduce<number | null>((top, result) => (top === null || result.reached_level > top ? result.reached_level : top), null);

  return (
    <div className="space-y-5">
      {back}

      <section className={`${card} flex flex-wrap items-center gap-4 p-5`}>
        <span className="mg-avatar flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-green-600 text-xl font-bold text-white" aria-hidden="true">{initials}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-gray-900">{student.fullName}</h2>
            <StatusBadge status={student.status} />
          </div>
          <p className="mt-1 text-sm text-gray-600">
            {[student.grade, student.school].filter(Boolean).join(" · ") || "Ma’lumot kiritilmagan"}
          </p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
            {student.phone1 && <a className="inline-flex items-center gap-1.5 text-green-700 hover:underline" href={telHref(student.phone1)}><Phone size={14} />{displayPhone(student.phone1)}</a>}
            {student.fatherPhone && <span className="text-gray-600">Ota: <a className="text-green-700 hover:underline" href={`tel:${student.fatherPhone}`}>{student.fatherPhone}</a></span>}
            {student.motherPhone && <span className="text-gray-600">Ona: <a className="text-green-700 hover:underline" href={`tel:${student.motherPhone}`}>{student.motherPhone}</a></span>}
          </div>
        </div>
      </section>

      <JourneyTimeline studentId={student.id} />
      {getUserRole() === "manager" && <StudentAccountCard studentId={student.id} />}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Davomat" value={attendance.rate === null ? "—" : `${attendance.rate}%`} hint={`${attendance.lessons} ta darsdan`} tone={attendance.rate !== null && attendance.rate < 75 ? "text-red-600" : undefined} />
        <Stat label="O‘rtacha dars bahosi" value={attendance.averages.lesson === null ? "—" : attendance.averages.lesson.toFixed(1)} hint="5 ballik tizim" />
        <Stat label="Eng yuqori daraja" value={best === null ? "—" : `${best}-daraja`} hint={`${student.testResults.length} ta imtihon`} />
        <Stat label="Qarz" value={money(finance.debt)} hint={`To‘langan: ${money(finance.paid)}`} tone={finance.debt > 0 ? "text-red-600" : "text-green-700"} />
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="O‘quvchi kartasi bo‘limlari">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`inline-flex h-10 items-center gap-2 rounded-[10px] border px-4 text-sm font-semibold transition ${tab === item.id ? "border-green-600 bg-green-600 text-white shadow-sm" : "border-gray-200 bg-white text-gray-700 hover:border-green-500 hover:bg-green-50"}`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      <div role="tabpanel">
        {tab === "general" && <General data={data} />}
        {tab === "exams" && <Exams data={data} />}
        {tab === "journal" && <Journal data={data} />}
        {tab === "groups" && <Groups data={data} />}
        {tab === "payments" && <Payments data={data} />}
      </div>
    </div>
  );
}
