import { useEffect, useState } from "react";
import { BookOpen, Check, ClipboardList, CreditCard, FileCheck2, Handshake, UsersRound, X, type LucideIcon } from "lucide-react";
import { getStudentJourney, type JourneyStep, type StudentJourney } from "../services/api";
import { formatIsoDate } from "../services/dates";

const ICONS: Record<JourneyStep["key"], LucideIcon> = {
  intake: ClipboardList,
  exam: FileCheck2,
  deal: Handshake,
  group: UsersRound,
  firstLesson: BookOpen,
  firstPayment: CreditCard,
};

const TONE: Record<JourneyStep["state"], { ring: string; text: string }> = {
  done: { ring: "border-green-600 bg-green-600 text-white", text: "text-gray-900" },
  current: { ring: "border-amber-500 bg-amber-50 text-amber-700", text: "text-gray-900" },
  declined: { ring: "border-red-500 bg-red-50 text-red-600", text: "text-red-700" },
  waiting: { ring: "border-gray-200 bg-gray-50 text-gray-400", text: "text-gray-400" },
};

/** O'quvchi yo'li: anketadan birinchi to'lovgacha qadamlar, kim javobgar va nima kechikkani. */
export default function JourneyTimeline({ studentId }: { studentId: string }) {
  const [journey, setJourney] = useState<StudentJourney | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setJourney(null);
    setFailed(false);
    getStudentJourney(studentId)
      .then((data) => active && setJourney(data))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [studentId]);

  if (failed) return null;
  if (!journey) return <section className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white" aria-label="Öquvçi yöli yuklanmoqda" />;

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5" aria-label="Öquvçi yöli">
      <h3 className="mb-4 text-sm font-bold text-gray-900">Öquvçi yöli</h3>
      <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {journey.steps.map((step, index) => {
          const Icon = ICONS[step.key];
          const tone = TONE[step.state];
          return (
            <li key={step.key} className="relative min-w-0" aria-current={step.state === "current" || step.state === "declined" ? "step" : undefined}>
              {index > 0 && <span className={`absolute -left-2 top-[18px] hidden h-0.5 w-4 lg:block ${step.state === "waiting" ? "bg-gray-200" : "bg-green-600"}`} aria-hidden="true" />}
              <div className="flex items-center gap-3">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 ${tone.ring}`}>
                  {step.state === "done" ? <Check size={18} /> : step.state === "declined" ? <X size={18} /> : <Icon size={17} />}
                </span>
                <div className="min-w-0">
                  <b className={`block truncate text-sm ${tone.text}`}>{step.label}</b>
                  <span className="block truncate text-xs text-gray-500">{step.owner}</span>
                </div>
              </div>
              <p className="mt-2 min-h-5 text-xs text-gray-600">
                {step.state === "done" && step.at ? formatIsoDate(step.at.slice(0, 10)) : step.state === "waiting" ? "Oldingi qadam tugaşini kutmoqda" : step.state === "declined" ? "Töxtagan (rad etildi)" : `Hozir navbat: ${step.owner.toLowerCase()}`}
                {step.by && step.state === "done" ? ` · ${step.by}` : ""}
              </p>
              {step.detail && <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{step.detail}</p>}
              {step.overdue && <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">Keçikdi</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
