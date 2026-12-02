import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ClipboardCheck, GraduationCap, ListChecks, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import './teacher-pages.css';

const DAYS = [
  { short: 'Du', full: 'Dushanba' }, { short: 'Se', full: 'Seshanba' },
  { short: 'Cho', full: 'Chorshanba' }, { short: 'Pay', full: 'Payshanba' },
  { short: 'Ju', full: 'Juma' }, { short: 'Sha', full: 'Shanba' },
  { short: 'Ya', full: 'Yakshanba' },
];
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

function todayISO() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function dateFromISO(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

function formatDate(iso: string, includeYear = false) {
  const date = dateFromISO(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${includeYear ? `, ${date.getFullYear()}` : ''}`;
}

function weekOf(date: string) {
  const anchor = dateFromISO(date);
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() - ((anchor.getDay() + 6) % 7));
  return DAYS.map((day, index) => {
    const value = new Date(monday);
    value.setDate(monday.getDate() + index);
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const dayOfMonth = String(value.getDate()).padStart(2, '0');
    return { ...day, date: value.getDate(), iso: `${value.getFullYear()}-${month}-${dayOfMonth}` };
  });
}

export default function TeacherSchedulePage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayISO);

  useEffect(() => {
    getTeacherDashboard()
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Dars jadvalini yuklab bo‘lmadi.'));
  }, []);

  const week = useMemo(() => weekOf(selectedDate), [selectedDate]);
  const selectedDay = week.find((day) => day.iso === selectedDate) ?? week[0];
  const dayIndex = DAYS.findIndex((day) => day.short === selectedDay.short) + 1;
  const lessons = data?.groups
    .flatMap((group) => group.schedule.filter((slot) => slot.day_of_week === dayIndex).map((slot) => ({ group, slot })))
    .sort((a, b) => a.slot.start_time.localeCompare(b.slot.start_time)) ?? [];
  const weekLabel = `${formatDate(week[0].iso)} — ${formatDate(week[6].iso)}`;

  function shiftWeek(amount: number) {
    const next = dateFromISO(selectedDate);
    next.setDate(next.getDate() + amount * 7);
    setSelectedDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`);
  }

  return <div className="teacher-workspace-page teacher-schedule-page">
    <header className="teacher-page-heading">
      <div><span className="teacher-page-eyebrow">ROZIY MAKTABI · O‘QITUVCHI ISH JOYI</span><h1>Dars jadvali</h1><p>Haftalik mashg‘ulotlaringiz va rejalashtirilgan mavzular.</p></div>
      <button type="button" className="teacher-page-today" onClick={() => setSelectedDate(todayISO())}><CalendarDays size={16} /> Bugungi kun</button>
    </header>
    {error && <p className="teacher-alert" role="alert">{error}</p>}
    {!data ? <div className="teacher-loading">Jadval yuklanmoqda…</div> : <div className="teacher-schedule-layout">
      <div className="teacher-schedule-main">
        <section className="teacher-full-schedule">
          <header className="teacher-full-schedule-toolbar">
            <div><span className="teacher-page-eyebrow">HAFTALIK JADVAL</span><strong>{weekLabel}</strong></div>
            <div className="teacher-schedule-controls"><button type="button" aria-label="Oldingi hafta" onClick={() => shiftWeek(-1)}><ArrowLeft size={16} /></button><button type="button" className="teacher-week-today" onClick={() => setSelectedDate(todayISO())}>Bugun</button><button type="button" aria-label="Keyingi hafta" onClick={() => shiftWeek(1)}><ArrowRight size={16} /></button></div>
          </header>

          <div className="teacher-schedule-week" role="tablist" aria-label="Hafta kunlari">
            {week.map((day) => {
              const dayNumber = DAYS.findIndex((item) => item.short === day.short) + 1;
              const hasLessons = data.groups.some((group) => group.schedule.some((slot) => slot.day_of_week === dayNumber));
              return <button type="button" role="tab" aria-selected={selectedDate === day.iso} className={selectedDate === day.iso ? 'active' : ''} key={day.iso} onClick={() => setSelectedDate(day.iso)}>
                <span>{day.short}</span><b>{day.date}</b><small>{hasLessons ? 'Dars bor' : 'Bo‘sh'}</small>
              </button>;
            })}
          </div>

          <div className="teacher-selected-day-heading"><div><span className="teacher-page-eyebrow">TANLANGAN SANA</span><h2>{selectedDay.full}</h2></div><span>{formatDate(selectedDate, true)}</span></div>
          {lessons.length ? <div className="teacher-schedule-agenda">{lessons.map(({ group, slot }, index) => <Link className="teacher-schedule-lesson" key={`${group.id}-${slot.start_time}-${index}`} to={teacherRoute(`/teacher/groups/${group.id}`)}>
            <span className="teacher-agenda-time"><b>{slot.start_time.slice(0, 5)}</b><i />{slot.end_time.slice(0, 5)}</span><span className="teacher-agenda-color" /><span className="teacher-agenda-main"><strong>{group.name}</strong><small>{group.studentCount} nafar o‘quvchi</small></span><span className="teacher-agenda-action">Guruhni ochish <ArrowRight size={14} /></span>
          </Link>)}</div> : <div className="teacher-schedule-empty"><CalendarDays size={19} /><strong>{data.groups.length ? 'Bu kunga dars belgilanmagan' : 'Hozircha guruh biriktirilmagan'}</strong><span>{data.groups.length ? 'Jadval menejer tomonidan biriktiriladi.' : 'Guruh va dars jadvali biriktirilgach, mashg‘ulotlar shu yerda ko‘rinadi.'}</span></div>}
        </section>
      </div>

      <aside className="teacher-schedule-rail">
        <section className="teacher-rail-card teacher-plan-rail">
          <header><span className="teacher-rail-icon"><ListChecks size={17} /></span><div><span className="teacher-page-eyebrow">MENEJER REJALASHTIRGAN</span><h2>Kelgusi mavzular</h2></div></header>
          <p className="teacher-rail-description">Yaqin darslarda o‘tiladigan mavzular.</p>
          {data.upcomingLessons.length ? <div className="teacher-rail-lessons">{data.upcomingLessons.slice(0, 6).map((lesson) => <Link className="teacher-rail-lesson" to={teacherRoute(`/teacher/groups/${lesson.groupId}?tab=journal`)} key={lesson.id}>
            <time><b>{dateFromISO(lesson.lessonDate).getDate()}</b><small>{MONTHS[dateFromISO(lesson.lessonDate).getMonth()].slice(0, 3)}</small></time><span><strong>{lesson.topic}</strong><small>{lesson.groupName}</small></span><ArrowRight size={15} />
          </Link>)}</div> : <div className="teacher-rail-empty">Hozircha dars mavzusi rejalashtirilmagan.</div>}
        </section>

        <section className="teacher-rail-card teacher-shortcuts">
          <span className="teacher-page-eyebrow">TEZKOR VOSITALAR</span>
          <div className="teacher-shortcuts-grid">
            <Link to={teacherRoute('/teacher/journal')}><span><ClipboardCheck size={17} /></span><b>Jurnal</b></Link>
            <Link to={teacherRoute('/teacher/groups')}><span><Users size={17} /></span><b>Guruhlarim</b></Link>
            <Link to={teacherRoute('/teacher/students')}><span><GraduationCap size={17} /></span><b>O‘quvchilar</b></Link>
          </div>
        </section>
      </aside>
    </div>}
  </div>;
}
