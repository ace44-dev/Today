import { useState, type FormEvent } from 'react';
import { CalendarCheck, MapPin, Scale, Users, X } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { APPEAL_KINDS, fileAppeal, releaseRole, takeRole, type AppealKind, type TeacherEvent } from '../results/eventsStore';
import { useEvents } from '../results/useEvents';
import './teacher-results.css';

const today = () => new Date().toISOString().slice(0, 10);
const statusLabel = { active: 'Faol', completed: 'Yakunlangan', cancelled: 'Bekor qilingan' } as const;

export default function TeacherEventsPage() {
  const user = getAdminUser();
  const teacherId = user?.id ?? 0;
  const { events, appeals } = useEvents();
  const [appealFor, setAppealFor] = useState<TeacherEvent | null>(null);
  const [appealKind, setAppealKind] = useState<AppealKind>('attendance');
  const [appealReason, setAppealReason] = useState('');
  const [appealError, setAppealError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const active = events.filter((event) => event.status === 'active' && event.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const mine = events.filter((event) => event.roles.some((role) => role.assignments.some((item) => item.teacherId === teacherId)));

  const myRoleIn = (event: TeacherEvent) => event.roles.find((role) => role.assignments.some((item) => item.teacherId === teacherId));

  function take(eventId: string, roleId: string, roleName: string) {
    setError(''); setNotice('');
    if (!user) { setError('Qayta kiring.'); return; }
    const result = takeRole(eventId, roleId, teacherId, user.fullName);
    if (!result.ok) { setError(result.error); return; }
    setNotice(`“${roleName}” roli band qilindi. KPI tadbir yakunlangach beriladi.`);
  }

  function release(eventId: string) {
    setError(''); setNotice('');
    const result = releaseRole(eventId, teacherId);
    if (!result.ok) { setError(result.error); return; }
    setNotice('Rol bekor qilindi.');
  }

  function openAppeal(event: TeacherEvent) {
    const assignment = myRoleIn(event)?.assignments.find((item) => item.teacherId === teacherId);
    setAppealFor(event);
    setAppealKind(assignment && !assignment.attended ? 'attendance' : 'other');
    setAppealReason(''); setAppealError(''); setError(''); setNotice('');
  }

  function submitAppeal(submitEvent: FormEvent) {
    submitEvent.preventDefault();
    if (!appealFor || !user) return;
    const result = fileAppeal(appealFor.id, teacherId, user.fullName, appealKind, appealReason);
    if (!result.ok) { setAppealError(result.error); return; }
    setAppealFor(null);
    setNotice('Apellyatsiya yuborildi. Natijasi shu sahifada ko‘rinadi.');
  }

  return <div className="teacher-workspace-page results-page">
    <header className="teacher-page-heading">
      <div>
        <span className="teacher-page-eyebrow">O‘qituvchi ish joyi</span>
        <h1>Tadbirlar</h1>
        <p>Faol tadbirlardan birida rol band qiling. Tadbir yakunlangach, qatnashganingiz uchun KPI beriladi.</p>
      </div>
    </header>
    {error && <p className="results-alert" role="alert">{error}</p>}
    {notice && <p className="results-notice" role="status">{notice}</p>}

    <section className="results-list">
      <h2><CalendarCheck size={18} /> Faol tadbirlar ({active.length})</h2>
      {active.length === 0 ? <p className="results-empty">Hozircha faol tadbir yo‘q.</p> : <ul className="events-grid">
        {active.map((event) => {
          const taken = myRoleIn(event);
          return <li key={event.id} className="event-card">
            <div>
              <strong>{event.title}</strong>
              <span>{event.date}{event.time ? ` · ${event.time}` : ''}</span>
              {event.place && <small><MapPin size={13} /> {event.place}</small>}
              {event.description && <small>{event.description}</small>}
            </div>
            <div className="event-roles">
              {event.roles.map((role) => {
                const mineHere = taken?.id === role.id;
                const full = role.assignments.length >= role.slots;
                return <div key={role.id} className={`event-role ${mineHere ? 'is-mine' : ''}`}>
                  <span><b>{role.name}</b><small><Users size={12} /> {role.assignments.length}/{role.slots} · +{role.kpi} KPI</small></span>
                  {mineHere
                    ? <button type="button" className="results-secondary" onClick={() => release(event.id)}>Bekor qilish</button>
                    : <button type="button" className="results-primary" disabled={Boolean(taken) || full} onClick={() => take(event.id, role.id, role.name)}>{full ? 'Band' : 'Band qilish'}</button>}
                </div>;
              })}
            </div>
          </li>;
        })}
      </ul>}
    </section>

    <section className="results-list">
      <h2>Mening ishtirokim ({mine.length})</h2>
      {mine.length === 0 ? <p className="results-empty">Hali hech qaysi tadbirda rol band qilmagansiz.</p> : <ul>
        {mine.map((event) => {
          const role = myRoleIn(event);
          const assignment = role?.assignments.find((item) => item.teacherId === teacherId);
          const earned = event.status === 'completed' && assignment?.attended;
          const eventAppeals = appeals.filter((item) => item.eventId === event.id && item.teacherId === teacherId);
          const hasPending = eventAppeals.some((item) => item.status === 'pending');
          return <li key={event.id}>
            <div><strong>{event.title}</strong><span>Rol: {role?.name} · {event.date}</span><small>{statusLabel[event.status]}{!assignment?.attended ? ' · qatnashmagan deb belgilangan' : ''}</small>
              {eventAppeals.map((item) => <div key={item.id} className={`appeal-note is-${item.status}`}>
                <b>Apellyatsiya: {item.status === 'pending' ? 'ko‘rib chiqilmoqda' : item.status === 'accepted' ? 'qabul qilindi' : 'rad etildi'}</b>
                <span>{item.reason}</span>
                {item.response && <span>Javob ({item.resolvedBy}): {item.response}</span>}
              </div>)}
            </div>
            <div className="results-side"><b className={earned ? '' : 'is-pending'}>{earned ? `+${role?.kpi}` : event.status === 'active' && assignment?.attended ? `${role?.kpi} (kutilmoqda)` : '0'} KPI</b>
              {event.status !== 'cancelled' && <button type="button" className="results-secondary" disabled={hasPending} onClick={() => openAppeal(event)}><Scale size={14} /> {hasPending ? 'Ko‘rib chiqilmoqda' : 'Apellyatsiya'}</button>}
            </div>
          </li>;
        })}
      </ul>}
    </section>

    {appealFor && <div className="results-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setAppealFor(null); }}>
      <form className="results-form results-modal" role="dialog" aria-modal="true" aria-labelledby="appeal-title" onSubmit={submitAppeal}>
        <div className="results-modal-head"><h2 id="appeal-title">Apellyatsiya</h2><button type="button" className="results-close" aria-label="Yopish" onClick={() => setAppealFor(null)}><X size={18} /></button></div>
        <p className="results-hint">Tadbir: <b>{appealFor.title}</b> ({appealFor.date}) · Rol: <b>{myRoleIn(appealFor)?.name}</b></p>
        {appealError && <p className="results-alert" role="alert">{appealError}</p>}
        <label>Nomuvofiqlik turi
          <select value={appealKind} onChange={(e) => setAppealKind(e.target.value as AppealKind)}>
            {APPEAL_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        <label>Izoh (nima noto‘g‘ri?)<textarea rows={4} value={appealReason} onChange={(e) => setAppealReason(e.target.value)} required /></label>
        <button type="submit" className="results-primary" style={{ marginTop: 12 }}>Yuborish</button>
      </form>
    </div>}
  </div>;
}
