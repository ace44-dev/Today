import { useEffect, useState } from 'react';
import { ArrowRight, CalendarDays, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import './teacher-pages.css';

const dayLabels = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'];

export default function TeacherGroupsPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { getTeacherDashboard().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Guruhlarni yuklab bo‘lmadi.')); }, []);

  return <div className="teacher-workspace-page">
    <header className="teacher-page-heading"><div><span className="teacher-page-eyebrow">O‘QITUVCHI ISH JOYI</span><h1>Guruhlarim</h1><p>Sizga biriktirilgan sinflar, o‘quvchilar va dars jadvali.</p></div></header>
    {error && <p className="teacher-alert" role="alert">{error}</p>}
    {!data ? <div className="teacher-loading">Guruhlar yuklanmoqda…</div> : data.groups.length ? <section className="teacher-page-groups">{data.groups.map((group) => <Link className="teacher-page-group-card" to={teacherRoute(`/teacher/groups/${group.id}`)} key={group.id}>
      <div className="teacher-page-group-top"><span className="teacher-page-group-icon"><Users size={19} /></span><span className="teacher-group-open">Guruhni ochish <ArrowRight size={15} /></span></div>
      <span className="teacher-page-eyebrow">GURUH</span><h2>{group.name}</h2>
      <div className="teacher-page-group-stats"><span><GraduationCap size={16} />{group.studentCount} o‘quvchi</span><span><CalendarDays size={15} />{group.schedule.length} dars / hafta</span></div>
      <div className="teacher-page-mini-schedule">{group.schedule.length ? group.schedule.map((slot, index) => <span key={`${slot.day_of_week}-${index}`}><b>{dayLabels[slot.day_of_week - 1]}</b>{slot.start_time.slice(0, 5)}</span>) : <small>Haftalik jadval kiritilmagan</small>}</div>
      <footer>Jurnal va o‘quvchilar <ArrowRight size={16} /></footer>
    </Link>)}</section> : <EmptyState title="Sizga guruh biriktirilmagan" description="Administrator guruhni biriktirgach, o‘quvchilar, jadval va jurnal shu sahifada ko‘rinadi." />}
  </div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="teacher-page-empty"><span><Users size={21} /></span><div><strong>{title}</strong><p>{description}</p></div></div>;
}
