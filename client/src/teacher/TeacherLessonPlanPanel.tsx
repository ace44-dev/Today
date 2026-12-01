import { formatUzDate } from '../services/dates'
import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, List } from 'lucide-react';
import './teacher-plan.css';

type LessonPlan = { id: number; lessonDate: string; topic: string; homework: string };

type Props = {
  plans: LessonPlan[];
  onOpenLesson: (date: string) => void;
};

const WEEKDAYS = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'];

export default function TeacherLessonPlanPanel({ plans, onOpenLesson }: Props) {
  const [month, setMonth] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  });
  const [view, setView] = useState<'calendar' | 'list'>('calendar');

  const monthPlans = useMemo(() => plans
    .filter((plan) => plan.lessonDate.startsWith(`${month}-`))
    .sort((a, b) => a.lessonDate.localeCompare(b.lessonDate)), [month, plans]);
  const calendarDays = useMemo(() => {
    const firstDay = new Date(`${month}-01T12:00:00`);
    const offset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(firstDay.getFullYear(), firstDay.getMonth() + 1, 0).getDate();
    const byDate = new Map(monthPlans.map((plan) => [plan.lessonDate, plan]));
    return [
      ...Array.from({ length: offset }, (_, index) => ({ key: `blank-${index}`, day: null, plan: undefined })),
      ...Array.from({ length: daysInMonth }, (_, index) => {
        const day = index + 1;
        const date = `${month}-${String(day).padStart(2, '0')}`;
        return { key: date, day, plan: byDate.get(date) };
      }),
    ];
  }, [month, monthPlans]);

  function shiftMonth(offset: number) {
    const [year, currentMonth] = month.split('-').map(Number);
    const next = new Date(year, currentMonth - 1 + offset, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`);
  }

  return <section className="teacher-plan-card">
    <div className="teacher-plan-toolbar">
      <div><h2>Dars rejasi</h2><p>Menejer rejalashtirgan mavzular</p></div>
      <div className="teacher-plan-actions">
        <div className="teacher-plan-month"><button type="button" aria-label="Oldingi oy" onClick={() => shiftMonth(-1)}><ArrowLeft size={16} /></button><label><CalendarDays size={16} /><input aria-label="Dars rejasi oyi" type="month" value={month} onChange={(event) => setMonth(event.target.value)} /></label><button type="button" aria-label="Keyingi oy" onClick={() => shiftMonth(1)}><ArrowRight size={16} /></button></div>
        <div className="teacher-mode-switch"><button type="button" className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')}><CalendarDays size={14} /> Kalendar</button><button type="button" className={view === 'list' ? 'active' : ''} onClick={() => setView('list')}><List size={14} /> Ro‘yxat</button></div>
      </div>
    </div>
    {view === 'calendar' ? <div className="teacher-plan-calendar"><div className="teacher-plan-weekdays">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div><div className="teacher-plan-days">{calendarDays.map(({ key, day, plan }) => day === null ? <span key={key} className="teacher-plan-day blank" /> : <button type="button" key={key} className={`teacher-plan-day ${plan ? 'has-plan' : ''}`} onClick={() => plan && onOpenLesson(plan.lessonDate)} aria-label={plan ? `${day}-sana: ${plan.topic}` : `${day}-sana, reja yo‘q`}><span>{day}</span>{plan && <strong>{plan.topic}</strong>}</button>)}</div></div>
      : monthPlans.length ? <div className="teacher-plan-list">{monthPlans.map((plan) => <button type="button" className="teacher-plan-row" key={plan.id} onClick={() => onOpenLesson(plan.lessonDate)}><span>{formatUzDate(new Date(`${plan.lessonDate}T12:00:00`), { weekday: 'short', month: 'short' })}</span><strong>{plan.topic}</strong><ArrowRight size={16} /></button>)}</div>
        : <div className="teacher-empty compact">Bu oy uchun dars rejasi kiritilmagan.</div>}
    {!monthPlans.length && view === 'calendar' && <p className="teacher-plan-empty-note">Bu oyda menejer kiritgan dars rejasi yo‘q.</p>}
  </section>;
}
