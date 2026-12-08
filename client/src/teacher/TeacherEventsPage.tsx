import { useEffect, useState, type FormEvent } from 'react';
import { CalendarCheck, Check, Clock, MapPin, Scale, Users, X } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { APPEAL_KINDS, fileAppeal, releaseRole, takeRole, type AppealKind, type TeacherEvent } from '../results/eventsStore';
import { useEvents } from '../results/useEvents';
import { assetUrl } from '../services/siteApi';
import TpModal from './TpModal';
import './tp.css';

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const STATUS_LABEL = { active: 'Faol', completed: 'Yakunlangan', cancelled: 'Bekor qilingan' } as const;
const today = () => new Date().toISOString().slice(0, 10);
const dayOf = (iso: string) => new Date(`${iso}T12:00:00`);

function whenText(iso: string) {
  const days = Math.round((dayOf(iso).getTime() - dayOf(today()).getTime()) / 86_400_000);
  if (days === 0) return 'Bugun';
  if (days === 1) return 'Ertaga';
  return days > 0 ? `${days} kundan keyin` : `${-days} kun oldin`;
}

function DateBadge({ iso }: { iso: string }) {
  const date = dayOf(iso);
  return <span className="tp-evdate" aria-hidden="true"><b>{date.getDate()}</b><small>{MONTHS[date.getMonth()]}</small></span>;
}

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

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const active = events.filter((event) => event.status === 'active' && event.date >= today()).sort((a, b) => a.date.localeCompare(b.date));
  const myRoleIn = (event: TeacherEvent) => event.roles.find((role) => role.assignments.some((item) => item.teacherId === teacherId));
  const mine = events.filter((event) => myRoleIn(event)).sort((a, b) => b.date.localeCompare(a.date));
  const upcomingMine = active.filter((event) => myRoleIn(event)).length;

  function take(eventId: string, roleId: string, roleName: string) {
    setError(''); setNotice('');
    if (!user) { setError('Qayta kiring.'); return; }
    void takeRole(eventId, roleId).then((result) => {
      if (!result.ok) { setError(result.error); return; }
      setNotice(`“${roleName}” roli band qilindi. KPI tadbir yakunlangach beriladi.`);
    });
  }

  function release(eventId: string) {
    setError(''); setNotice('');
    void releaseRole(eventId).then((result) => {
      if (!result.ok) { setError(result.error); return; }
      setNotice('Rol bekor qilindi.');
    });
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
    void fileAppeal(appealFor.id, teacherId, user.fullName, appealKind, appealReason).then((result) => {
      if (!result.ok) { setAppealError(result.error); return; }
      setAppealFor(null);
      setNotice('Apellyatsiya yuborildi. Natijasi shu sahifada ko‘rinadi.');
    });
  }

  return <div className="tp-page tp-narrow">
    <header className="tp-head">
      <h1>Tadbirlar</h1>
      <p>{active.length ? `${active.length} ta faol tadbir${upcomingMine ? ` · ${upcomingMine} tasida siz qatnashasiz` : ''}` : 'Faol tadbir yo‘q'}. Rol band qiling, tadbir yakunlangach KPI beriladi.</p>
    </header>

    {error && <p className="tp-alert" role="alert">{error}</p>}
    {notice && <p className="tp-notice" role="status"><Check size={15} /> {notice}<button type="button" aria-label="Yopish" onClick={() => setNotice('')}><X size={14} /></button></p>}

    <section className="tp-section" aria-labelledby="tp-ev-active">
      <h2 id="tp-ev-active">Faol tadbirlar</h2>
      {active.length === 0 ? <div className="tp-card"><div className="tp-empty"><CalendarCheck size={24} /><b>Hozircha faol tadbir yo‘q</b><span>Menejer yangi tadbir qo‘shganda shu yerda paydo bo‘ladi.</span></div></div> : <div className="tp-evgrid">
        {active.map((event) => {
          const taken = myRoleIn(event);
          return <article key={event.id} className={`tp-card tp-event ${taken ? 'is-mine' : ''}`}>
            {event.imageUrl && <img src={assetUrl(event.imageUrl)} alt="" loading="lazy" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 12, marginBottom: 12 }} />}
            <header className="tp-event-head">
              <DateBadge iso={event.date} />
              <div className="tp-event-title">
                <strong>{event.title}</strong>
                <small>
                  <span className={event.date === today() ? 'tp-soon' : ''}>{whenText(event.date)}</span>
                  {event.time && <span><Clock size={13} /> {event.time}</span>}
                  {event.place && <span><MapPin size={13} /> {event.place}</span>}
                </small>
              </div>
              {taken && <span className="tp-chip is-live">Siz: {taken.name}</span>}
            </header>
            {event.description && <p className="tp-event-desc">{event.description}</p>}
            <ul className="tp-roles">
              {event.roles.map((role) => {
                const mineHere = taken?.id === role.id;
                const full = role.assignments.length >= role.slots;
                return <li key={role.id} className={`tp-role ${mineHere ? 'is-mine' : ''}`}>
                  <span className="tp-role-info"><b>{role.name}</b><small><Users size={12} /> {role.assignments.length}/{role.slots} o‘rin · +{role.kpi} ming so‘m</small></span>
                  {mineHere
                    ? <button type="button" className="tp-btn" onClick={() => release(event.id)}>Bekor qilish</button>
                    : <button type="button" className="tp-btn is-primary" disabled={Boolean(taken) || full} title={taken ? 'Bu tadbirda siz allaqachon rol band qilgansiz' : full ? 'Barcha o‘rinlar band' : undefined} onClick={() => take(event.id, role.id, role.name)}>{full ? 'Band' : 'Band qilish'}</button>}
                </li>;
              })}
            </ul>
          </article>;
        })}
      </div>}
    </section>

    <section className="tp-section" aria-labelledby="tp-ev-mine">
      <h2 id="tp-ev-mine">Mening ishtirokim {mine.length > 0 && <i>{mine.length}</i>}</h2>
      {mine.length === 0 ? <div className="tp-card"><div className="tp-empty"><b>Hali hech qaysi tadbirda rol band qilmagansiz</b><span>Yuqoridagi faol tadbirdan rol tanlang.</span></div></div> : <div className="tp-card tp-mylist">
        {mine.map((event) => {
          const role = myRoleIn(event);
          const assignment = role?.assignments.find((item) => item.teacherId === teacherId);
          const earned = event.status === 'completed' && assignment?.attended;
          const eventAppeals = appeals.filter((item) => item.eventId === event.id && item.teacherId === teacherId);
          const hasPending = eventAppeals.some((item) => item.status === 'pending');
          const missed = assignment && !assignment.attended;
          return <div key={event.id} className="tp-my">
            <DateBadge iso={event.date} />
            <div className="tp-my-info">
              <strong>{event.title}</strong>
              <small>Rol: {role?.name} · {STATUS_LABEL[event.status]}{missed ? ' · qatnashmagan deb belgilangan' : ''}</small>
            </div>
            <span className={`tp-chip ${earned ? 'is-live' : missed ? 'is-missing' : 'is-next'}`}>{earned ? `+${role?.kpi} ming so‘m` : missed ? '0 so‘m' : event.status === 'active' ? `${role?.kpi} ming so‘m kutilmoqda` : '0 so‘m'}</span>
            {event.status !== 'cancelled' && <button type="button" className="tp-btn" disabled={hasPending} onClick={() => openAppeal(event)}><Scale size={14} /> {hasPending ? 'Ko‘rib chiqilmoqda' : 'Apellyatsiya'}</button>}
            {eventAppeals.length > 0 && <div className="tp-appeals">{eventAppeals.map((item) => <div key={item.id} className={`tp-appeal is-${item.status}`}>
              <b>Apellyatsiya: {item.status === 'pending' ? 'ko‘rib chiqilmoqda' : item.status === 'accepted' ? 'qabul qilindi' : 'rad etildi'}</b>
              <span>{item.reason}</span>
              {item.response && <span>Javob ({item.resolvedBy}): {item.response}</span>}
            </div>)}</div>}
          </div>;
        })}
      </div>}
    </section>

    {appealFor && <TpModal title="Apellyatsiya" onClose={() => setAppealFor(null)}>
      <form className="tp-form" onSubmit={submitAppeal}>
        <p className="tp-hint">Tadbir: <b>{appealFor.title}</b> ({appealFor.date}) · Rol: <b>{myRoleIn(appealFor)?.name}</b></p>
        {appealError && <p className="tp-alert" role="alert">{appealError}</p>}
        <label className="tp-field">Nomuvofiqlik turi
          <select value={appealKind} onChange={(event) => setAppealKind(event.target.value as AppealKind)}>
            {APPEAL_KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}
          </select>
        </label>
        <label className="tp-field">Nima noto‘g‘ri?
          <textarea rows={4} value={appealReason} onChange={(event) => setAppealReason(event.target.value)} required />
        </label>
        <footer className="tp-modal-foot">
          <button type="button" className="tp-btn" onClick={() => setAppealFor(null)}>Bekor qilish</button>
          <button type="submit" className="tp-btn is-primary">Yuborish</button>
        </footer>
      </form>
    </TpModal>}
  </div>;
}
