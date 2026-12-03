import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, ClipboardCheck, GraduationCap, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import './teacher-pages.css';

const dayLabels = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'];

export default function TeacherGroupsPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getTeacherDashboard()
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Guruhlarni yuklab bo‘lmadi.'));
  }, []);

  const stats = useMemo(() => {
    if (!data) return null;
    return {
      groups: data.groups.length,
      students: data.groups.reduce((sum, group) => sum + group.studentCount, 0),
      weeklyLessons: data.groups.reduce((sum, group) => sum + group.schedule.length, 0),
    };
  }, [data]);

  return <div className="teacher-workspace-page teacher-groups-studio">
    <header className="teacher-page-heading">
      <div>
        <span className="teacher-page-eyebrow">O‘qituvchi ish joyi</span>
        <h1>Guruhlarim</h1>
        <p>Sizga biriktirilgan sinflar, o‘quvchilar va dars jadvali — hammasi bir joyda.</p>
      </div>
      {stats ? <div className="teacher-heading-stats">
        <span><b>{stats.groups}</b> guruh</span>
        <span><b>{stats.students}</b> o‘quvchi</span>
        <span><b>{stats.weeklyLessons}</b> dars / hafta</span>
      </div> : null}
    </header>

    <div className="teacher-quick-actions">
      <Link to={teacherRoute('/teacher/schedule')}><CalendarDays size={16} />Dars jadvali</Link>
      <Link to={teacherRoute('/teacher/journal')}><ClipboardCheck size={16} />Jurnal</Link>
      <Link to={teacherRoute('/teacher/students')}><GraduationCap size={16} />O‘quvchilar</Link>
    </div>

    {error && <p className="teacher-alert" role="alert">{error}</p>}
    {!data ? <div className="teacher-loading">Guruhlar yuklanmoqda…</div> : data.groups.length ? <section className="teacher-page-groups">{data.groups.map((group) => <Link className="teacher-page-group-card" to={teacherRoute(`/teacher/groups/${group.id}`)} key={group.id}>
      <div className="teacher-page-group-top">
        <span className="teacher-page-group-icon"><Users size={18} /></span>
        {group.averageGrade != null && Number.isFinite(Number(group.averageGrade))
          ? <span className="teacher-page-score">{Number(group.averageGrade).toFixed(1)}<small>o‘rtacha</small></span>
          : <span className="teacher-group-open">Ochish <ArrowRight size={14} /></span>}
      </div>
      <span className="teacher-page-eyebrow">Guruh</span>
      <h2>{group.name}</h2>
      <div className="teacher-page-group-stats">
        <span><GraduationCap size={15} />{group.studentCount} o‘quvchi</span>
        <span><CalendarDays size={14} />{group.schedule.length} dars / hafta</span>
      </div>
      <div className="teacher-page-mini-schedule">
        {group.schedule.length
          ? group.schedule.map((slot, index) => <span key={`${slot.day_of_week}-${index}`} className={`teacher-day-chip shade-${index % 4}`}><b>{dayLabels[slot.day_of_week - 1]}</b>{slot.start_time.slice(0, 5)}</span>)
          : <small>Haftalik jadval kiritilmagan</small>}
      </div>
      <footer>Jurnal va o‘quvchilar <ArrowRight size={15} /></footer>
    </Link>)}</section> : <EmptyState title="Sizga guruh biriktirilmagan" description="Administrator guruhni biriktirgach, o‘quvchilar, jadval va jurnal shu sahifada ko‘rinadi." />}
  </div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="teacher-page-empty"><span><Users size={21} /></span><div><strong>{title}</strong><p>{description}</p></div></div>;
}
