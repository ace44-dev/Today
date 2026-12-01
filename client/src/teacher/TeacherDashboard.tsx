import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, BookOpen, CalendarDays, GraduationCap, Users } from 'lucide-react';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';

const DAYS = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];

export default function TeacherDashboard() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getTeacherDashboard().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Panel ma’lumotlarini yuklab bo‘lmadi.'));
  }, []);

  const studentCount = data?.groups.reduce((sum, group) => sum + group.studentCount, 0) ?? 0;
  const upcomingCount = data?.groups.filter((group) => group.nextLessonDate).length ?? 0;

  return <div className="teacher-dashboard">
    <section className="teacher-welcome"><div><span className="teacher-eyebrow">BUGUNGI ISH REJANGIZ</span><h1>Assalomu alaykum, <em>{data?.teacher.fullName.trim() || 'ustoz'}</em></h1><p>Guruhlaringiz, bugungi dars va o‘quvchilar rivojini bir joyda kuzating.</p></div><span className="teacher-date-stamp"><CalendarDays size={17} />{new Date().toLocaleDateString('uz-UZ', { weekday: 'long', day: 'numeric', month: 'long' })}</span></section>
    <section className="teacher-overview"><article><span><Users size={19} /></span><div><small>Mening guruhlarim</small><strong>{data?.groups.length ?? '—'}</strong></div></article><article><span className="blue"><GraduationCap size={19} /></span><div><small>O‘quvchilar</small><strong>{data ? studentCount : '—'}</strong></div></article><article><span className="gold"><CalendarDays size={19} /></span><div><small>Darsi rejalangan guruh</small><strong>{data ? upcomingCount : '—'}</strong></div></article></section>
    <div className="teacher-section-title"><div><h2>Mening guruhlarim</h2><p>Biriktirilgan sinf va dars jadvali</p></div></div>
    {error && <p className="teacher-alert" role="alert">{error}</p>}
    {!data && !error ? <div className="teacher-loading">Yuklanmoqda…</div> : data?.groups.length ? <section className="teacher-group-grid">{data.groups.map((group, index) => <Link key={group.id} to={teacherRoute(`/teacher/groups/${group.id}`)} className="teacher-group-card" style={{ animationDelay: `${index * 55}ms` }}><div className="teacher-group-top"><span className="teacher-group-symbol"><BookOpen size={20} /></span><span className="teacher-group-next">{group.nextLessonDate ? new Date(`${group.nextLessonDate}T12:00:00`).toLocaleDateString('uz-UZ', { day: 'numeric', month: 'short' }) : 'Reja kutilmoqda'}</span></div><h3>{group.name}</h3><div className="teacher-group-meta"><span><Users size={15} />{group.studentCount} o‘quvchi</span>{group.averageGrade !== null && <span><GraduationCap size={15} />O‘rtacha {group.averageGrade}</span>}</div><div className="teacher-group-schedule">{group.schedule.map((slot, slotIndex) => <span key={`${slot.day_of_week}-${slotIndex}`}>{DAYS[slot.day_of_week - 1]} <i>{slot.start_time}–{slot.end_time}</i></span>)}</div><footer>Guruhga kirish <ArrowUpRight size={16} /></footer></Link>)}</section> : <section className="teacher-empty"><span><Users size={23} /></span><h3>Guruhlar hali biriktirilmagan</h3><p>Guruh va dars jadvali biriktirilgach, ular shu panelda ko‘rinadi.</p></section>}
  </div>;
}
