import { formatUzDate } from '../services/dates'
import { CalendarDays, ClipboardList } from 'lucide-react';
import type { JournalLessonSummary } from '../services/teacherApi';
import './teacher-journal-period.css';

type Props = {
  lessons: JournalLessonSummary[];
  loading: boolean;
  onOpenLesson: (date: string) => void;
};

const ATTENDANCE: Record<string, string> = { present: 'Keldi', late: 'Kechikdi', absent: 'Kelmagan' };
const DISCIPLINE: Record<string, string> = { good: 'Yaxshi', warning: 'Ogohlantirish', issue: 'Muammo' };

export default function TeacherJournalPeriod({ lessons, loading, onOpenLesson }: Props) {
  if (loading) return <div className="teacher-loading">Jurnal yozuvlari yuklanmoqda…</div>;
  if (!lessons.length) return <div className="teacher-empty compact"><span><ClipboardList size={21} /></span><h3>Bu davrda jurnal yozuvi yo‘q</h3><p>Dars rejalashtirilgach va jurnal saqlangach, baho, davomat va xulq yozuvlari shu yerda ko‘rinadi.</p></div>;

  return <section className="teacher-period-journal" aria-label="Davr bo‘yicha jurnal">
    {lessons.map((lesson) => <article className="teacher-period-lesson" key={lesson.id}>
      <header><div><span><CalendarDays size={15} /> {formatUzDate(new Date(`${lesson.lessonDate}T12:00:00`), { weekday: 'long', month: 'long' })}</span><h3>{lesson.topic}</h3></div><button type="button" onClick={() => onOpenLesson(lesson.lessonDate)}>Kunlik jurnalni ochish</button></header>
      {lesson.homework && <p className="teacher-period-homework"><strong>Uyga vazifa:</strong> {lesson.homework}</p>}
      {lesson.entries.length ? <div className="teacher-journal-table-wrap"><table className="teacher-journal-table"><thead><tr><th>O‘quvchi</th><th>Davomat</th><th>Baho</th><th>Darsdagi xulqi</th><th>Izoh</th></tr></thead><tbody>{lesson.entries.map((entry) => <tr key={entry.studentId}><td><strong>{entry.fullName}</strong></td><td><span className={`history-pill ${entry.attendance}`}>{ATTENDANCE[entry.attendance]}</span></td><td><span className={`history-grade ${entry.grade ? `grade-${entry.grade}` : ''}`}>{entry.grade ?? '—'}</span></td><td><span className={`history-pill ${entry.discipline}`}>{DISCIPLINE[entry.discipline]}</span></td><td>{entry.note || '—'}</td></tr>)}</tbody></table></div> : <p className="teacher-period-unmarked">Bu dars uchun jurnal hali saqlanmagan.</p>}
    </article>)}
  </section>;
}
