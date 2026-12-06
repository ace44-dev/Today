import { useEffect, useMemo, useState } from 'react';
import { TriangleAlert, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData, type TeacherGroup } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import { nextLessonText } from './nextLesson';
import './tp.css';

const LOW_GRADE = 3;

const gradeOf = (group: TeacherGroup) => (group.averageGrade != null && Number.isFinite(Number(group.averageGrade)) ? Number(group.averageGrade) : null);

export default function TeacherGroupsPage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getTeacherDashboard()
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Guruhlarni yuklab bo‘lmadi.'));
  }, []);

  const totalStudents = useMemo(() => data?.groups.reduce((sum, group) => sum + group.studentCount, 0) ?? 0, [data]);

  return <div className="tp-page">
    <header className="tp-head">
      <h1>Guruhlarim</h1>
      <p>{data ? `${data.groups.length} guruh · ${totalStudents} o‘quvchi` : 'Sizga biriktirilgan guruhlar'}</p>
    </header>

    {error && <p className="tp-alert" role="alert">{error}</p>}
    {!data ? <div className="tp-card"><div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div></div>
      : data.groups.length ? <div className="tp-group-grid">
        {data.groups.map((group) => {
          const avg = gradeOf(group);
          const low = avg != null && avg < LOW_GRADE;
          const next = nextLessonText(group.schedule);
          return <article className="tp-card tp-gcard" key={group.id}>
            <div className="tp-gcard-top">
              <div className="tp-group-name">
                <Link to={teacherRoute(`/teacher/groups/${group.id}`)}><strong>{group.name}</strong></Link>
                <small>{[group.subject, group.roomName].filter(Boolean).join(' · ') || 'Fan va xona kiritilmagan'}</small>
              </div>
              <div className={`tp-gcard-grade ${low ? 'is-low' : ''}`}>
                <b>{avg != null ? avg.toFixed(1) : '—'}</b>
                <span>{low ? <><TriangleAlert size={11} /> Diqqat</> : 'o‘rtacha baho'}</span>
              </div>
            </div>
            <dl className="tp-gcard-facts">
              <div><dt>O‘quvchilar</dt><dd>{group.studentCount} ta</dd></div>
              <div><dt>Keyingi dars</dt><dd className={next?.soon ? 'tp-soon' : ''}>{next ? next.label : 'Jadval yo‘q'}</dd></div>
              <div><dt>Dars / hafta</dt><dd>{group.schedule.length} ta</dd></div>
            </dl>
            <div className="tp-group-actions">
              <Link className="tp-btn is-primary" to={teacherRoute(`/teacher/groups/${group.id}`)}>Jurnalni ochish</Link>
            </div>
          </article>;
        })}
      </div>
      : <EmptyState title="Sizga guruh biriktirilmagan" description="Menejer guruhni biriktirgach, o‘quvchilar, jadval va jurnal shu sahifada ko‘rinadi." />}
  </div>;
}

export function EmptyState({ title, description }: { title: string; description: string }) {
  return <div className="tp-card"><div className="tp-empty"><Users size={22} /><b>{title}</b><span>{description}</span></div></div>;
}
