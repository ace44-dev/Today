import { ArrowUpRight, BookOpen, CalendarDays, ClipboardList, Clock3 } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getAdminCourses, getApplicationStats } from "../services/api";

export default function AdminDashboard() {
  const isAdminSubdomain = window.location.hostname.toLowerCase().startsWith('admin.');
  const adminPath = (path: string) => isAdminSubdomain ? path.replace(/^\/admin\/?/, '/') : path;
  const [summary, setSummary] = useState<{ total: number; new: number; accepted: number; courses: number } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([getApplicationStats(), getAdminCourses()])
      .then(([stats, courses]) => setSummary({ ...stats, courses: courses.length }))
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "Statistikani yuklab bo‘lmadi."));
  }, []);

  const cards = [
    { title: "Jami kurslar", value: summary?.courses, description: "Faol va nofaol kurslar", icon: BookOpen, path: "/admin/courses", color: "green" },
    { title: "Jami arizalar", value: summary?.total, description: "Barcha kelib tushgan arizalar", icon: ClipboardList, path: "/admin/applications", color: "blue" },
    { title: "Yangi arizalar", value: summary?.new, description: "Bog‘lanish kutilmoqda", icon: ClipboardList, path: "/admin/applications", color: "orange" },
    { title: "Qabul qilinganlar", value: summary?.accepted, description: "Qabul qilingan arizalar", icon: ClipboardList, path: "/admin/applications", color: "purple" },
  ];

  return (
    <div className="admin-page">
      <div className="admin-welcome"><div><span className="admin-eyebrow">BOSHQARUV MARKAZI</span><h2>Xush kelibsiz!</h2><p>Today Ta’lim Markazining ma’muriy paneli. Kerakli bo‘limni tanlab, ishni boshlang.</p></div><div className="admin-welcome-icon"><BookOpen size={44} /></div></div>
      <div className="admin-section-heading"><div><h2>Umumiy ko‘rsatkichlar</h2><p>Ma’lumotlar bazadan olinadi.</p></div><span className="admin-date"><Clock3 size={15} />{new Date().toLocaleDateString("uz-UZ")}</span></div>
      <div className="admin-stat-grid">{cards.map(({ title, value, description, icon: Icon, path, color }) => <Link to={adminPath(path)} key={title} className="admin-stat-card"><div className="admin-stat-top"><span className={`admin-stat-icon ${color}`}><Icon size={21} /></span><ArrowUpRight size={18} className="admin-stat-arrow" /></div><p>{title}</p><strong className="admin-stat-value">{value ?? "—"}</strong><small>{description}</small></Link>)}</div>
      {error && <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="admin-section-heading"><div><h2>Tezkor amallar</h2><p>Asosiy boshqaruv bo‘limlariga tez o‘tish.</p></div></div>
      <div className="admin-quick-grid"><Link to={adminPath("/admin/courses")} className="admin-quick-card"><BookOpen size={23} /><span><strong>Kurslarni boshqarish</strong><small>Kurslar ro‘yxati va narxlari</small></span><ArrowUpRight size={18} /></Link><Link to={adminPath("/admin/applications")} className="admin-quick-card"><ClipboardList size={23} /><span><strong>Arizalarni ko‘rish</strong><small>O‘quvchilar murojaatlari</small></span><ArrowUpRight size={18} /></Link><Link to={adminPath("/admin/schedule")} className="admin-quick-card"><CalendarDays size={23} /><span><strong>Dars jadvali</strong><small>Dars vaqtlari va xonalar</small></span><ArrowUpRight size={18} /></Link></div>
    </div>
  );
}
