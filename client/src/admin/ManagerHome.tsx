import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CalendarCheck, CalendarClock, ClipboardCheck, RefreshCw, Sun, UserPlus } from "lucide-react";
import { getAbsentStudents, getDesk, type DeskLesson } from "../services/attendanceApi";
import { getStudentStats, type StudentStats } from "../services/api";
import { getTasks, type Task } from "../services/tasksApi";
import { listLeaves } from "../services/hrApi";
import { getAdminUser } from "../services/auth";
import { panelPath } from "../services/subdomains";
import { ErrorNote } from "./studentUi";
import { PageHeader, secondaryButton, todayIso } from "./ui";

const MONTHS = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const WEEKDAYS = ["Yakşanba", "Duşanba", "Seşanba", "Çorşanba", "Payşanba", "Juma", "Şanba"];

type Line = { label: string; value: number; tone?: "red" | "amber" | "green" };

/** Bitta karta: sarlavha, 2-3 ta son va shu ishni qiladigan sahifaga havola. */
function Card({ icon, title, lines, to, action, note }: { icon: ReactNode; title: string; lines: Line[]; to: string; action: string; note?: string }) {
  const tone = (t?: Line["tone"]) => (t === "red" ? "text-red-600" : t === "amber" ? "text-amber-700" : t === "green" ? "text-green-700" : "text-gray-900");
  return (
    <section className="flex flex-col rounded-2xl border border-gray-200 bg-white p-5">
      <h2 className="flex items-center gap-2 text-sm font-bold text-gray-900"><span className="text-green-700">{icon}</span>{title}</h2>
      <dl className="mt-4 space-y-2">
        {lines.map((line) => (
          <div key={line.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-sm text-gray-600">{line.label}</dt>
            <dd className={`text-xl font-bold ${line.value > 0 ? tone(line.tone) : "text-gray-400"}`}>{line.value}</dd>
          </div>
        ))}
      </dl>
      {note && <p className="mt-3 text-xs text-gray-500">{note}</p>}
      <Link to={panelPath(to)} className={`${secondaryButton} mt-auto !mt-4 justify-center`}>{action}</Link>
    </section>
  );
}

/** Servis menejerining bosh sahifasi: bugun nima qilish kerak. Hamma son shu sahifalardagi bilan bir xil manbadan. */
export default function ManagerHome() {
  const [lessons, setLessons] = useState<DeskLesson[] | null>(null);
  const [absent, setAbsent] = useState(0);
  const [stats, setStats] = useState<StudentStats | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [leaves, setLeaves] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const userId = getAdminUser()?.id;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const today = todayIso();
    const results = await Promise.allSettled([
      getDesk(today),
      getAbsentStudents({ date: today }),
      getStudentStats(),
      getTasks(),
      listLeaves({ status: "pending" }),
    ]);
    const [desk, abs, st, tk, lv] = results;
    if (desk.status === "fulfilled") setLessons(desk.value);
    if (abs.status === "fulfilled") setAbsent(abs.value.length);
    if (st.status === "fulfilled") setStats(st.value);
    if (tk.status === "fulfilled") setTasks(tk.value);
    if (lv.status === "fulfilled") setLeaves(lv.value.items.length);
    if (results.some((r) => r.status === "rejected")) setError("Ba’zi ma’lumotlar yuklanmadi. «Yangilaş» ni bosing.");
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const all = lessons ?? [];
  const overdue = all.filter((l) => l.state === "overdue").length;
  const taken = all.filter((l) => l.state === "taken").length;
  const mine = tasks.filter((t) => t.status !== "completed" && (!userId || t.assigneeId === userId));
  const lateTasks = mine.filter((t) => t.overdue).length;
  const now = new Date();
  const date = `${WEEKDAYS[now.getDay()]}, ${now.getDate()}-${MONTHS[now.getMonth()]}`;

  return (
    <div className="space-y-4">
      <PageHeader
        icon={<Sun size={22} />}
        title="Bugun"
        description={`${date}. Bugungi işlar bir joyda: sonni körib, kerakli bölimga öting.`}
        actions={<button type="button" onClick={() => void load()} disabled={loading} className={secondaryButton}><RefreshCw size={16} /> Yangilaş</button>}
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card
          icon={<CalendarCheck size={18} />}
          title="Öquvçilar davomati"
          lines={[
            { label: "Bugungi darslar", value: all.length },
            { label: "Davomat olinmagan, muddat ötgan", value: overdue, tone: "red" },
            { label: "Bugun kelmaganlar", value: absent, tone: "amber" },
          ]}
          note={lessons && all.length === 0 ? "Bugun dars yöq yoki guruhlarga dars jadvali kiritilmagan." : taken ? `Davomat olingan: ${taken} ta dars.` : undefined}
          to="/admin/attendance"
          action="Davomatga ötiş"
        />
        <Card
          icon={<UserPlus size={18} />}
          title="Qabul"
          lines={[
            { label: "Imtihon kutmoqda", value: stats?.waiting ?? 0, tone: "amber" },
            { label: "24 soatdan beri imtihonsiz", value: stats?.untested ?? 0, tone: "red" },
            { label: "Imtihon topşirgan, guruh kutmoqda", value: stats?.tested ?? 0, tone: "green" },
          ]}
          to="/admin/students"
          action="Qabulga ötiş"
        />
        <Card
          icon={<ClipboardCheck size={18} />}
          title="Vazifalarim"
          lines={[
            { label: "Bajarilmagan", value: mine.length },
            { label: "Muddati ötgan", value: lateTasks, tone: "red" },
          ]}
          to="/admin/tasks"
          action="Vazifalarga ötiş"
        />
        <Card
          icon={<CalendarClock size={18} />}
          title="Xodim ruxsatlari"
          lines={[{ label: "Qaroringizni kutmoqda", value: leaves, tone: "amber" }]}
          to="/admin/staff-leaves"
          action="Ruxsatlarga ötiş"
        />
      </div>
    </div>
  );
}
