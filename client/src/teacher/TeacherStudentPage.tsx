import { formatUzDate } from '../services/dates'
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, GraduationCap, TrendingDown, TrendingUp, Minus, UserRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getTeacherStudent } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import './teacher-student-trend.css';

type StudentData = Awaited<ReturnType<typeof getTeacherStudent>>;

const attendanceLabels: Record<string, string> = { present: 'Keldi', late: 'Kechikdi', absent: 'Kelmagan' };

function gradesFor(history: NonNullable<StudentData>['history']) {
  return history.flatMap((entry) => [entry.lessonGrade, entry.homeworkGrade, entry.conductGrade]
    .filter((grade): grade is number => grade !== null));
}

export default function TeacherStudentPage() {
  const { studentId: rawId } = useParams();
  const studentId = Number(rawId);
  const [data, setData] = useState<StudentData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!Number.isInteger(studentId) || studentId < 1) {
      setError('O‘quvchi raqami noto‘g‘ri.');
      return;
    }
    getTeacherStudent(studentId)
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'O‘quvchi ma’lumotini yuklab bo‘lmadi.'));
  }, [studentId]);

  const average = useMemo(() => {
    const grades = data ? gradesFor(data.history) : [];
    return grades.length ? (grades.reduce((sum, grade) => sum + grade, 0) / grades.length).toFixed(1) : '—';
  }, [data]);
  const trend = useMemo(() => {
    const grades = data ? gradesFor(data.history) : [];
    const recent = grades.slice(0, 5);
    const previous = grades.slice(5, 10);
    if (recent.length < 2 || previous.length < 2) return { direction: 'unknown', label: 'Ma’lumot kam' };
    const mean = (items: number[]) => items.reduce((sum, grade) => sum + grade, 0) / items.length;
    const change = Number((mean(recent) - mean(previous)).toFixed(1));
    if (change >= 0.3) return { direction: 'up', label: `+${change} yaxshilanish` };
    if (change <= -0.3) return { direction: 'down', label: `${change} pasayish` };
    return { direction: 'steady', label: 'Barqaror' };
  }, [data]);
  const attendanceCount = data?.history.filter((entry) => entry.attendance === 'present' || entry.attendance === 'late').length ?? 0;
  const issueCount = data?.history.filter((entry) => entry.conductGrade !== null && entry.conductGrade <= 2).length ?? 0;

  if (error) return <div className="teacher-alert" role="alert">{error}</div>;
  if (!data) return <div className="teacher-loading">O‘quvchi ma’lumoti yuklanmoqda…</div>;

  const { student, history } = data;
  const initials = student.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  const gradeLabel = student.grade ? (/-sinf\b/i.test(student.grade) ? student.grade : `${student.grade}-sinf`) : '—';

  return <div className="teacher-student-page">
    <Link to={teacherRoute(`/teacher/groups/${student.groupId}`)} className="teacher-back-link"><ArrowLeft size={16} /> {student.groupName} guruhiga qaytish</Link>
    <header className="teacher-student-heading">
      <span className="teacher-student-avatar large">{initials || <UserRound size={25} />}</span>
      <div><span className="teacher-eyebrow">O‘QUVCHI KARTASI</span><h1>{student.fullName}</h1><p>{student.groupName} · {gradeLabel}</p></div>
    </header>
    <section className="teacher-student-summary">
      <article><span><GraduationCap size={18} /></span><small>Qabul darajasi</small><strong>{student.admissionLevel || 'Kiritilmagan'}</strong></article>
      <article><span><GraduationCap size={18} /></span><small>O‘rtacha baho</small><strong>{average}<i> / 5</i></strong></article>
      <article><span><CalendarDays size={18} /></span><small>Qatnashgan dars</small><strong>{attendanceCount}</strong></article>
      <article><span><UserRound size={18} /></span><small>Intizom qaydi</small><strong>{issueCount}</strong></article>
      <article className={`trend-${trend.direction}`}><span>{trend.direction === 'up' ? <TrendingUp size={18} /> : trend.direction === 'down' ? <TrendingDown size={18} /> : <Minus size={18} />}</span><small>Baholar trendi</small><strong>{trend.label}</strong></article>
    </section>
    {student.admissionTestResults.length > 0 && <section className="teacher-admission-results"><div className="teacher-section-title"><div><h2>Qabul testi natijalari</h2><p>Qabul jarayonida topshirilgan fanlar bo‘yicha natijalar</p></div></div><div className="teacher-admission-grid">{student.admissionTestResults.map((result, index) => <article key={`${result.subject}-${index}`}><small>{result.subject}</small><strong>{result.score}<i> / {result.total}</i></strong><span>{result.reached_level}-daraja</span></article>)}</div></section>}
    <section className="teacher-history-card">
      <div className="teacher-section-title"><div><h2>Baholar va darslar tarixi</h2><p>Oxirgi darslar bo‘yicha natijalar</p></div><span>{history.length} ta dars</span></div>
      {history.length ? <div className="teacher-history-table-wrap"><table className="teacher-history-table"><thead><tr><th>Sana</th><th>Dars mavzusi</th><th>Davomat</th><th>Dars</th><th>Uyga vazifa</th><th>Xulq</th><th>Izoh</th></tr></thead><tbody>{history.map((entry, index) => <tr key={`${entry.lessonDate}-${index}`}><td>{formatUzDate(new Date(`${entry.lessonDate}T12:00:00`), { month: 'short', year: true })}</td><td><strong>{entry.topic}</strong></td><td><span className={`history-pill ${entry.attendance}`}>{attendanceLabels[entry.attendance] ?? entry.attendance}</span></td>{([entry.lessonGrade, entry.homeworkGrade, entry.conductGrade]).map((grade, gradeIndex) => <td key={gradeIndex}><span className={`history-grade ${grade ? `grade-${grade}` : ''}`}>{grade ?? '—'}</span></td>)}<td>{entry.note || '—'}</td></tr>)}</tbody></table></div> : <div className="teacher-empty compact">Hozircha jurnalga kiritilgan darslar yo‘q.</div>}
    </section>
  </div>;
}
