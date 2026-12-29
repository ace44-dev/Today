import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, DoorOpen, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData, type TeacherGroup, type TeacherScheduleSlot } from '../services/teacherApi';
import { formatUzDate } from '../services/dates';
import { teacherRoute } from './teacherRoutes';
import { PageHeader } from '../admin/ui';
import './tp.css';

type Status = 'done' | 'ongoing' | 'upcoming';
type Lesson = { group: TeacherGroup; slot: TeacherScheduleSlot; start: number; end: number; status: Status; topic: string | null };

const STATUS_LABEL: Record<Status, string> = { done: 'Tugagan', ongoing: 'Davom etmoqda', upcoming: 'Hali boşlanmagan' };
const CHIP: Record<Status, string> = { done: 'is-done', ongoing: 'is-live', upcoming: 'is-next' };

function pad(value: number) { return String(value).padStart(2, '0'); }
function isoOf(date: Date) { return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`; }
function todayISO() {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Tashkent', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
function nowMinutes() {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(values.hour) % 24 * 60 + Number(values.minute);
}
function dateFromISO(iso: string) {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}
function minutesOf(time: string) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}
const WEEK_DAYS = ['Du', 'Se', 'Ço', 'Pay', 'Ju', 'Şa', 'Ya'];
function capitalize(text: string) { return text.charAt(0).toUpperCase() + text.slice(1); }
function clock(minutes: number) { return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`; }
function duration(minutes: number) { const h = Math.floor(minutes / 60); const m = minutes % 60; return h ? `${h} soat${m ? ` ${m} daq` : ''}` : `${m} daq`; }

export default function TeacherSchedulePage() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [now, setNow] = useState(nowMinutes);
  const dateInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getTeacherDashboard()
      .then(setData)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Dars jadvalini yuklab bölmadi.'));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(nowMinutes()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const today = todayISO();
  const isToday = selectedDate === today;
  const date = dateFromISO(selectedDate);
  const dayNumber = ((date.getDay() + 6) % 7) + 1; // 1 = dushanba

  const lessons = useMemo<Lesson[]>(() => {
    if (!data) return [];
    return data.groups
      .flatMap((group) => group.schedule.filter((slot) => slot.day_of_week === dayNumber).map((slot) => ({ group, slot })))
      .map(({ group, slot }) => {
        const start = minutesOf(slot.start_time);
        const end = minutesOf(slot.end_time);
        const status: Status = selectedDate < today ? 'done' : selectedDate > today ? 'upcoming' : now >= end ? 'done' : now >= start ? 'ongoing' : 'upcoming';
        const plan = data.upcomingLessons.find((lesson) => lesson.groupId === group.id && lesson.lessonDate === selectedDate);
        return { group, slot, start, end, status, topic: plan?.topic ?? null };
      })
      .sort((a, b) => a.start - b.start);
  }, [data, dayNumber, now, selectedDate, today]);

  function shiftDay(amount: number) {
    const next = dateFromISO(selectedDate);
    next.setDate(next.getDate() + amount);
    setSelectedDate(isoOf(next));
  }

  const totalStudents = lessons.reduce((sum, lesson) => sum + lesson.group.studentCount, 0);
  const totalMinutes = lessons.reduce((sum, lesson) => sum + (lesson.end - lesson.start), 0);
  const monday = dateFromISO(selectedDate); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  return <div className="tp-page">
    <PageHeader
      icon={<CalendarDays size={22} />}
      title="Dars jadvali"
      description={`${capitalize(formatUzDate(date, { month: 'long', weekday: 'long', year: true }))}${isToday ? ' · bugun' : ''}`}
      actions={<div className="tp-toolbar">
        <button type="button" className="tp-icon-btn is-bordered" aria-label="Oldingi kun" onClick={() => shiftDay(-1)}><ChevronLeft size={18} /></button>
        <button type="button" className="tp-btn" disabled={isToday} onClick={() => setSelectedDate(today)}>Bugun</button>
        <button type="button" className="tp-icon-btn is-bordered" aria-label="Keyingi kun" onClick={() => shiftDay(1)}><ChevronRight size={18} /></button>
        <button type="button" className="tp-icon-btn is-bordered" aria-label="Sana tanlaş" onClick={() => dateInput.current?.showPicker?.()}><CalendarDays size={17} /></button>
        <input ref={dateInput} type="date" className="tp-sr-date" tabIndex={-1} aria-hidden="true" value={selectedDate} onChange={(event) => event.target.value && setSelectedDate(event.target.value)} />
      </div>}
    />

    {error && <p className="tp-alert" role="alert">{error}</p>}
    {!data ? <div className="tp-card"><div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div></div> : <>
      <div className="tp-weekbar" role="tablist" aria-label="Hafta kunlari">
        {WEEK_DAYS.map((label, index) => {
          const day = new Date(monday); day.setDate(monday.getDate() + index);
          const iso = isoOf(day);
          const count = data.groups.reduce((sum, group) => sum + group.schedule.filter((slot) => slot.day_of_week === index + 1).length, 0);
          return <button type="button" role="tab" aria-selected={iso === selectedDate} key={iso} className={`tp-day ${iso === selectedDate ? 'is-selected' : ''} ${iso === today ? 'is-today' : ''}`} onClick={() => setSelectedDate(iso)}>
            <small>{label}</small>
            <b>{day.getDate()}</b>
            <span className="tp-day-dots" title={`${count} ta dars`}>{count > 0 ? <i /> : null}</span>
          </button>;
        })}
      </div>

      {lessons.length === 0 ? <div className="tp-card"><div className="tp-empty">
        <CalendarDays size={22} />
        <b>{data.groups.length ? 'Bu kunga dars belgilanmagan' : 'Hozirça guruh biriktirilmagan'}</b>
        <span>{data.groups.length ? 'Yuqoridan boşqa kunni tanlang.' : 'Menejer guruh biriktirgaç, darslar şu yerda körinadi.'}</span>
      </div></div> : <>
        <p className="tp-day-total"><b>{lessons.length}</b> dars · <b>{duration(totalMinutes)}</b> · <b>{totalStudents}</b> öquvçi</p>
        <ul className="tp-sched">
          {lessons.map((lesson, index) => {
            const previous = lessons[index - 1];
            const gapMinutes = previous ? lesson.start - previous.end : 0;
            const progress = lesson.status === 'ongoing' ? Math.min(100, Math.max(0, ((now - lesson.start) / (lesson.end - lesson.start)) * 100)) : 0;
            const name = lesson.group.subject || lesson.group.name;
            const detail = lesson.topic ?? (lesson.group.subject ? lesson.group.name : null);
            return <Fragment key={`${lesson.group.id}-${lesson.slot.start_time}`}>
              {gapMinutes >= 5 && <li className="tp-sched-gap" aria-hidden="true">{duration(gapMinutes)} tanaffus</li>}
              <li>
                <Link className={`tp-sched-card is-${lesson.status}`} to={teacherRoute(`/teacher/groups/${lesson.group.id}?tab=journal`)}>
                  <div className="tp-sched-time"><b>{clock(lesson.start)}</b><span>{clock(lesson.end)}</span></div>
                  <div className="tp-sched-main">
                    <strong>{name}</strong>
                    <span className={detail ? 'tp-sched-topic' : 'tp-sched-topic is-empty'}>{detail ?? 'Mavzu kiritilmagan'}</span>
                    <small><span><DoorOpen size={13} /> {lesson.group.roomName || 'Xona belgilanmagan'}</span><span><Users size={13} /> {lesson.group.studentCount} öquvçi</span></small>
                  </div>
                  <span className={`tp-chip ${CHIP[lesson.status]}`}>{lesson.status === 'done' && <Check size={12} />}{STATUS_LABEL[lesson.status]}</span>
                  {lesson.status === 'ongoing' && <div className="tp-sched-progress" aria-hidden="true"><i style={{ width: `${progress}%` }} /></div>}
                </Link>
              </li>
            </Fragment>;
          })}
        </ul>
        <p className="tp-hint">Darsni bossangiz, guruh jurnali oçiladi.</p>
      </>}
    </>}
  </div>;
}
