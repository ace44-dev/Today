import { CalendarDays, ChevronRight, Clock, Coffee, GraduationCap, MapPin, Plane, Timer, Users } from 'lucide-react';
import type { HrMe } from './hrApi';
import { uzNum } from '../../lib/num';

/** Dushanbadan boshlab: getDay() raqami va qisqa nomi. */
const WEEK: Array<[number, string]> = [[1, 'Du'], [2, 'Se'], [3, 'Ch'], [4, 'Pa'], [5, 'Ju'], [6, 'Sh'], [0, 'Ya']];
const som = (value: number) => `${uzNum.format(value)} söm`;
const fmt = (date: string) => date.split('-').reverse().join('.');
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('');

/** Xodim: o'z kartasi: lavozim, filial, ish jadvali va (bo'lsa) sinov holati. */
type ProfileView = 'leave' | 'practice' | 'team';

export default function ProfileTab({ me, isManager, onOpen }: { me: HrMe; isManager: boolean; onOpen: (view: ProfileView) => void }) {
  const links: Array<{ id: ProfileView; title: string; hint: string; Icon: typeof Plane }> = [
    { id: 'leave', title: 'Ta’til va ruxsat', hint: 'Ta’til, kech kelish yoki erta ketiş uçun ariza', Icon: Plane },
    { id: 'practice', title: 'O‘qiş va testlar', hint: 'Yo‘riqnomalar, mashq va imtihonlar', Icon: GraduationCap },
    ...(isManager ? [{ id: 'team' as const, title: 'Nazorat', hint: 'Filial xodimlarining bugungi davomati', Icon: Users }] : []),
  ];
  const work = new Set((me.workDays ?? []).map((d) => d % 7));
  const time = me.startTime && me.endTime ? `${me.startTime.slice(0, 5)} – ${me.endTime.slice(0, 5)}` : null;
  const p = me.probation;
  const percent = p && p.days > 0 ? Math.min(100, Math.round((p.paidDays / p.days) * 100)) : 0;

  return (
    <section className="hr-leave hr-profile">
      <header className="hr-profile-head">
        <span className="hr-profile-avatar" aria-hidden="true">{initials(me.fullName)}</span>
        <div>
          <h2>{me.fullName}</h2>
          <p>{me.positionName ?? 'Lavozim belgilanmagan'}</p>
        </div>
      </header>
      <div className="hr-profile-tags">
        <span><MapPin size={15} aria-hidden="true" />{me.filialName ?? 'Filial yöq'}</span>
        {p && <span className="probation">Sinov muddatida</span>}
      </div>

      <nav className="hr-profile-card hr-profile-links" aria-label="Bölimlar">
        {links.map(({ id, title, hint, Icon }) => (
          <button key={id} className="hr-profile-row" onClick={() => onOpen(id)}>
            <span className="ic" aria-hidden="true"><Icon size={18} /></span>
            <div><b>{title}</b><small>{hint}</small></div>
            <ChevronRight size={18} className="chev" aria-hidden="true" />
          </button>
        ))}
      </nav>

      <h3 className="hr-profile-title">Ish jadvali</h3>
      <div className="hr-profile-card">
        <div className="hr-profile-row">
          <span className="ic" aria-hidden="true"><Clock size={18} /></span>
          <div><small>Smena</small><b>{me.shiftName ?? 'Belgilanmagan'}</b></div>
          {time && <b className="val">{time}</b>}
        </div>
        <div className="hr-profile-row">
          <span className="ic" aria-hidden="true"><CalendarDays size={18} /></span>
          <div><small>Ish kunlari</small>
            {work.size
              ? <ul className="hr-profile-days">{WEEK.map(([d, label]) => <li key={d} className={work.has(d) ? 'on' : ''}>{label}</li>)}</ul>
              : <b>Belgilanmagan</b>}
          </div>
        </div>
        {me.breakStart && me.breakEnd && (
          <div className="hr-profile-row">
            <span className="ic" aria-hidden="true"><Coffee size={18} /></span>
            <div><small>Tanaffus (ovqatlaniş)</small><b>{me.breakStart} – {me.breakEnd}</b></div>
          </div>
        )}
        {me.graceMin !== null && (
          <div className="hr-profile-row">
            <span className="ic" aria-hidden="true"><Timer size={18} /></span>
            <div><small>Kechikishga ruxsat</small><b>{me.graceMin} daqiqagaça</b></div>
          </div>
        )}
        {!me.shiftName && <p className="hr-profile-hint">Smena hali belgilanmagan. HR bölimi bilan boğlaning.</p>}
      </div>

      {p && (
        <>
          <h3 className="hr-profile-title">Sinov muddati</h3>
          <div className="hr-profile-card">
            <div className="hr-profile-progress">
              <div className="top"><b>{p.paidDays} / {p.days} kun</b><span>{p.round}-davr · {fmt(p.startDate)} dan</span></div>
              <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={p.days} aria-valuenow={p.paidDays}><i style={{ width: `${percent}%` }} /></div>
            </div>
            <dl className="hr-profile-figures">
              <div><dt>Kunlik töv</dt><dd>{som(p.dailyPay)}</dd></div>
              <div><dt>Hozirgaça</dt><dd>{som(p.earned)}</dd></div>
            </dl>
          </div>
        </>
      )}
    </section>
  );
}
