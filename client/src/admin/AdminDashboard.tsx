import { ArrowUpRight, BookOpen, CalendarDays, ClipboardList, Clock3, FileCheck2, ListChecks, UserPlus, UsersRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAdminCourses, getApplicationStats, getStudentStats, type StudentStats } from "../services/api";
import { getTaskStats, type TaskStats } from "../services/tasksApi";
import { getReportOverview, type ReportOverview } from "../services/academicApi";
import { daysAgoIso, money, todayIso } from "./ui";
import { panelPath } from "../services/subdomains";
import { formatUzDate } from "../services/dates";

export default function AdminDashboard() {
  const adminPath = panelPath;
  const [summary, setSummary] = useState<{ total: number; new: number; accepted: number; courses: number } | null>(null);
  const [students, setStudents] = useState<StudentStats | null>(null);
  const [report, setReport] = useState<ReportOverview | null>(null);
  const [tasks, setTasks] = useState<TaskStats | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getApplicationStats(), getAdminCourses(), getStudentStats(), getReportOverview(daysAgoIso(30), todayIso())])
      .then(([stats, courses, studentStats, overview]) => {
        setSummary({ ...stats, courses: courses.length });
        setStudents(studentStats);
        setReport(overview);
      })
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Statistikani yuklab bo‘lmadi."));
  }, []);

  useEffect(() => {
    getTaskStats().then(setTasks).catch(() => undefined);
  }, []);

  const cards = [
    { title: "Jami kurslar", value: summary?.courses, description: "Faol va nofaol kurslar", icon: BookOpen, path: "/admin/courses", color: "green" },
    { title: "Jami arizalar", value: summary?.total, description: "Barcha kelib tushgan arizalar", icon: ClipboardList, path: "/admin/applications", color: "blue" },
    { title: "Yangi arizalar", value: summary?.new, description: "Bog‘lanish kutilmoqda", icon: ClipboardList, path: "/admin/applications", color: "orange" },
    { title: "Qabul qilinganlar", value: summary?.accepted, description: "Qabul qilingan arizalar", icon: ClipboardList, path: "/admin/applications", color: "purple" },
  ];

  const monthCards = [
    { title: "Yangi o‘quvchilar", value: report?.students.registered, description: "Oxirgi 30 kun", icon: UserPlus, path: "/admin/students", color: "green" },
    { title: "Tushum", value: report ? money(report.finance.income) : undefined, description: "Oxirgi 30 kun", icon: ClipboardList, path: "/admin/finance", color: "blue" },
    { title: "Kitob buyurtmalari", value: report?.books.reduce((sum, b) => sum + b.count, 0), description: "Oxirgi 30 kun", icon: BookOpen, path: "/admin/book-orders", color: "orange" },
    { title: "Qoldiq", value: report ? money(report.finance.balance) : undefined, description: "Tushum − xarajat − kitoblar", icon: ClipboardList, path: "/admin/reports", color: "purple" },
  ];

  const studentCards = [
    { title: "Ro‘yxatdan o‘tganlar", value: students?.total, description: "Qabul bo‘limida", icon: UserPlus, path: "/admin/students", color: "green" },
    { title: "Imtihon kutmoqda", value: students ? students.waiting + students.testing : undefined, description: "Examiner testini kutayotganlar", icon: FileCheck2, path: "/admin/exam", color: "orange" },
    { title: "Test topshirgan", value: students?.tested, description: "Guruhga biriktirish kerak", icon: FileCheck2, path: "/admin/students", color: "blue" },
    { title: "Guruhga biriktirilgan", value: students?.grouped, description: "O‘qishni boshlaganlar", icon: UsersRound, path: "/admin/groups", color: "purple" },
  ];

  const taskCards = [
    { title: "Jami vazifalar", value: tasks?.totals.total, description: "Berilgan barcha vazifalar", icon: ListChecks, path: "/admin/tasks", color: "blue" },
    { title: "Jarayonda", value: tasks ? tasks.totals.inProgress + tasks.totals.pending : undefined, description: "Bajarilishi kutilmoqda", icon: ListChecks, path: "/admin/tasks", color: "orange" },
    { title: "Bajarilgan", value: tasks ? `${tasks.totals.completed} (${tasks.totals.completionRate}%)` : undefined, description: "Barcha bosqichlari tugagan", icon: ListChecks, path: "/admin/tasks", color: "green" },
    { title: "Muddati o‘tgan", value: tasks?.totals.overdue, description: "Zudlik bilan e’tibor kerak", icon: ListChecks, path: "/admin/tasks", color: "purple" },
  ];

  return (
    <div className="admin-page">
      <div className="admin-welcome"><div><span className="admin-eyebrow">BOSHQARUV MARKAZI</span><h2>Xush kelibsiz!</h2><p>Today Ta’lim Markazining ma’muriy paneli. Kerakli bo‘limni tanlab, ishni boshlang.</p></div><div className="admin-welcome-icon"><BookOpen size={44} /></div></div>
      <div className="admin-section-heading"><div><h2>Umumiy ko‘rsatkichlar</h2><p>Ma’lumotlar bazadan olinadi.</p></div><span className="admin-date"><Clock3 size={15} />{formatUzDate(new Date(), { month: "long", year: true })}</span></div>
      <div className="admin-stat-grid">{cards.map(({ title, value, description, icon: Icon, path, color }) => <Link to={adminPath(path)} key={title} className="admin-stat-card"><div className="admin-stat-top"><span className={`admin-stat-icon ${color}`}><Icon size={21} /></span><ArrowUpRight size={18} className="admin-stat-arrow" /></div><p>{title}</p><strong className="admin-stat-value">{value ?? "—"}</strong><small>{description}</small></Link>)}</div>
      <div className="admin-section-heading"><div><h2>Oxirgi 30 kun</h2><p>Qabul, moliya va kitob buyurtmalari.</p></div></div>
      <div className="admin-stat-grid">{monthCards.map(({ title, value, description, icon: Icon, path, color }) => <Link to={adminPath(path)} key={title} className="admin-stat-card"><div className="admin-stat-top"><span className={`admin-stat-icon ${color}`}><Icon size={21} /></span><ArrowUpRight size={18} className="admin-stat-arrow" /></div><p>{title}</p><strong className="admin-stat-value">{value ?? "—"}</strong><small>{description}</small></Link>)}</div>
      <div className="admin-section-heading"><div><h2>Qabul va imtihon</h2><p>O‘quvchilar oqimi: ro‘yxat → imtihon → guruh.</p></div></div>
      <div className="admin-stat-grid">{studentCards.map(({ title, value, description, icon: Icon, path, color }) => <Link to={adminPath(path)} key={title} className="admin-stat-card"><div className="admin-stat-top"><span className={`admin-stat-icon ${color}`}><Icon size={21} /></span><ArrowUpRight size={18} className="admin-stat-arrow" /></div><p>{title}</p><strong className="admin-stat-value">{value ?? "—"}</strong><small>{description}</small></Link>)}</div>
      <div className="admin-section-heading"><div><h2>Vazifalar</h2><p>Xodimlarga berilgan vazifalar holati.</p></div></div>
      <div className="admin-stat-grid">{taskCards.map(({ title, value, description, icon: Icon, path, color }) => <Link to={adminPath(path)} key={title} className="admin-stat-card"><div className="admin-stat-top"><span className={`admin-stat-icon ${color}`}><Icon size={21} /></span><ArrowUpRight size={18} className="admin-stat-arrow" /></div><p>{title}</p><strong className="admin-stat-value">{value ?? "—"}</strong><small>{description}</small></Link>)}</div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="admin-section-heading"><div><h2>Tezkor amallar</h2><p>Asosiy boshqaruv bo‘limlariga tez o‘tish.</p></div></div>
      <div className="admin-quick-grid"><Link to={adminPath("/admin/courses")} className="admin-quick-card"><BookOpen size={23} /><span><strong>Kurslarni boshqarish</strong><small>Kurslar ro‘yxati va narxlari</small></span><ArrowUpRight size={18} /></Link><Link to={adminPath("/admin/applications")} className="admin-quick-card"><ClipboardList size={23} /><span><strong>Arizalarni ko‘rish</strong><small>O‘quvchilar murojaatlari</small></span><ArrowUpRight size={18} /></Link><Link to={adminPath("/admin/schedule")} className="admin-quick-card"><CalendarDays size={23} /><span><strong>Dars jadvali</strong><small>Dars vaqtlari va xonalar</small></span><ArrowUpRight size={18} /></Link></div>
    </div>
  );
}
