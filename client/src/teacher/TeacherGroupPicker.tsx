import { useEffect, useState } from 'react';
import { ArrowUpRight, ClipboardCheck, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import { EmptyState } from './TeacherGroupsPage';
import './teacher-pages.css';

type Section = 'journal' | 'students';
const config: Record<Section, { eyebrow: string; title: string; description: string; tab: string; Icon: typeof ClipboardCheck }> = {
  journal: { eyebrow: 'BAHOLASH VA DAVOMAT', title: 'Jurnal', description: 'Davomatni belgilang va dars, uyga vazifa hamda xulq baholarini kiriting.', tab: 'journal', Icon: ClipboardCheck },
  students: { eyebrow: 'O‘QUVCHILAR BAZASI', title: 'O‘quvchilar', description: 'O‘quvchi kartasiga o‘tish uchun avval guruhni tanlang.', tab: 'students', Icon: GraduationCap },
};

export default function TeacherGroupPicker({ section }: { section: Section }) {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const page = config[section];
  const Icon = page.Icon;

  useEffect(() => { getTeacherDashboard().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bo‘lmadi.')); }, []);

  return <div className="teacher-workspace-page">
    <header className="teacher-page-heading"><div><span className="teacher-page-eyebrow">{page.eyebrow}</span><h1>{page.title}</h1><p>{page.description}</p></div><span className="teacher-page-heading-icon"><Icon size={20} /></span></header>
    {error && <p className="teacher-alert" role="alert">{error}</p>}
    {!data ? <div className="teacher-loading">Guruhlar yuklanmoqda…</div> : data.groups.length ? <section className="teacher-picker-list">{data.groups.map((group) => <Link className="teacher-picker-row" to={teacherRoute(`/teacher/groups/${group.id}?tab=${page.tab}`)} key={group.id}>
      <span className="teacher-picker-mark"><Users size={17} /></span><span className="teacher-picker-info"><strong>{group.name}</strong><small>{group.studentCount} o‘quvchi <i /> {group.schedule.map((slot) => ['Du','Se','Cho','Pay','Ju','Sha','Ya'][slot.day_of_week - 1]).join(' · ') || 'Jadval yo‘q'}</small></span><span className="teacher-picker-arrow"><ArrowUpRight size={17} /></span>
    </Link>)}</section> : <EmptyState title="Guruhlar hali biriktirilmagan" description="Bu bo‘limda ma’lumot ko‘rinishi uchun administrator sizga guruh va o‘quvchilarni biriktirishi kerak." />}
    {data?.groups.length ? <div className="teacher-picker-footnote"><Users size={15} /> Faqat sizga biriktirilgan guruhlar ko‘rsatiladi.</div> : null}
  </div>;
}
