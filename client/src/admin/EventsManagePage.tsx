import { useState, type FormEvent } from 'react';
import { CalendarDays, Plus, Trash2, X } from 'lucide-react';
import { APPEAL_KINDS, cancelEvent, completeEvent, createEvent, resolveAppeal, setAttendance } from '../results/eventsStore';
import { useEvents } from '../results/useEvents';
import FileUpload from './FileUpload';
import { assetUrl } from '../services/siteApi';
import '../teacher/teacher-results.css';
import { EmptyState, ModalEffects, PageHeader } from './ui';
import TimeInput from '../components/TimeInput';
import { getAdminUser } from '../services/auth';
import DayInput from '../components/DayInput';
import { dmyHm } from '../services/dates';

type RoleDraft = { name: string; kpi: number; slots: number };
const emptyRole = (): RoleDraft => ({ name: '', kpi: 5, slots: 1 });
const emptyForm = () => ({ title: '', description: '', date: '', time: '', place: '', imageUrl: '' });
const statusLabel = { active: 'Faol', completed: 'Yakunlangan', cancelled: 'Bekor qilingan' } as const;

export default function EventsManagePage() {
  const { events, appeals } = useEvents();
  // Tadbirni bosh menejer rejalashtiradi va yakunlaydi; menejer faqat qatnaşuv va e'tirozlarni belgilaydi.
  const canPlan = ['superadmin', 'head_manager'].includes(getAdminUser()?.role ?? '');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const pending = appeals.filter((appeal) => appeal.status === 'pending');
  const resolved = appeals.filter((appeal) => appeal.status !== 'pending');
  const eventTitle = (id: string) => events.find((event) => event.id === id)?.title ?? 'Tadbir';
  const roleName = (eventId: string, roleId: string) => events.find((event) => event.id === eventId)?.roles.find((role) => role.id === roleId)?.name ?? '';
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(emptyForm());
  const [roles, setRoles] = useState<RoleDraft[]>([emptyRole()]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');

  const updateRole = (index: number, patch: Partial<RoleDraft>) => setRoles((current) => current.map((role, i) => i === index ? { ...role, ...patch } : role));

  function submit(event: FormEvent) {
    event.preventDefault();
    setFormError('');
    void createEvent({ ...form, roles }).then((result) => {
      if (!result.ok) { setFormError(result.error); return; }
      setNotice('Tadbir yaratildi. Öqituvçilar uni “Tadbirlar” bölimida köradi.');
      setForm(emptyForm()); setRoles([emptyRole()]); setOpen(false);
    });
  }

  function act(pending: ReturnType<typeof completeEvent>, success: string) {
    setError(''); setNotice('');
    void pending.then((result) => {
      if (!result.ok) { setError(result.error); return; }
      setNotice(success);
    });
  }

  return <div className="results-page results-review">
    <PageHeader
      icon={<CalendarDays size={24} />}
      title="Tadbirlar"
      description={canPlan ? "Tadbir va rollarni yarating. Tadbir yakunlanganda qatnaşgan öqituvçilarga rol KPI’si beriladi." : "Tadbirlarni bosh menejer rejalaştiradi. Siz qatnaşganlarni va e’tirozlarni belgilaysiz."}
      actions={canPlan && <button type="button" className="results-primary" onClick={() => { setFormError(''); setNotice(''); setOpen(true); }}><Plus size={17} /> Yangi tadbir</button>}
    />
    {error && <p className="results-alert" role="alert">{error}</p>}
    {notice && <p className="results-notice" role="status">{notice}</p>}

    <section className="results-list">
      {events.length === 0 ? <EmptyState icon={<CalendarDays size={30} />} title="Hali tadbir yöq" text={canPlan ? '«Yangi tadbir» tugmasi bilan yarating.' : 'Tadbirni bosh menejer yaratadi, keyin şu yerda körinadi.'} /> : <ul>
        {events.map((event) => <li key={event.id} className={event.status === 'cancelled' ? 'is-flagged' : ''}>
          <div className="event-admin-main">
            {event.imageUrl && <img src={assetUrl(event.imageUrl)} alt="" loading="lazy" style={{ width: 64, height: 86, objectFit: 'cover', borderRadius: 8 }} />}
            <strong>{event.title} <small>({statusLabel[event.status]})</small></strong>
            <span>{event.date.split('-').reverse().join('.')}{event.time ? ` · ${event.time}` : ''}{event.place ? ` · ${event.place}` : ''}</span>
            {event.roles.map((role) => <div key={role.id} className="event-admin-role">
              <b>{role.name}</b> <small>{role.assignments.length}/{role.slots} örin · +{role.kpi} ming söm</small>
              {role.assignments.map((item) => <label key={item.teacherId} className="event-attendee">
                {item.teacherName}
                {event.status === 'active'
                  ? <><input type="checkbox" checked={item.attended} onChange={(e) => act(setAttendance(event.id, role.id, item.teacherId, e.target.checked), 'Qatnaşiş belgisi yangilandi.')} /> keldi</>
                  : <small>{item.attended ? '— qatnaşdi' : '— kelmadi'}</small>}
              </label>)}
            </div>)}
          </div>
          {canPlan && event.status === 'active' && <div className="results-side">
            <button type="button" className="results-primary" onClick={() => act(completeEvent(event.id), 'Tadbir yakunlandi, qatnaşgan öqituvçilarga KPI berildi.')}>Yakunlaş</button>
            <button type="button" className="results-secondary" onClick={() => act(cancelEvent(event.id), 'Tadbir bekor qilindi.')}>Bekor qiliş</button>
          </div>}
        </li>)}
      </ul>}
    </section>

    {appeals.length > 0 && <section className="results-list">
      <h2>Öqituvçilar e’tirozlari {pending.length > 0 && <span className="results-badge">{pending.length} yangi</span>}</h2>
      <p className="results-empty">Öqituvçi tadbirdagi qatnaşuvi yoki KPI böyiça e’tiroz bildirsa, şu yerda körib çiqasiz.</p>
      <ul>
        {[...pending, ...resolved].map((appeal) => <li key={appeal.id} className={appeal.status === 'rejected' ? 'is-flagged' : ''}>
          <div className="event-admin-main">
            <strong>{appeal.teacherName} — {eventTitle(appeal.eventId)} <small>({roleName(appeal.eventId, appeal.roleId)})</small></strong>
            <span>{APPEAL_KINDS.find((kind) => kind.id === appeal.kind)?.label}</span>
            <span>“{appeal.reason}”</span>
            <small>{dmyHm(new Date(appeal.createdAt))}</small>
            {appeal.status !== 'pending' && <small>{appeal.status === 'accepted' ? 'Qabul qilindi' : 'Rad etildi'} ({appeal.resolvedBy}){appeal.response ? `: ${appeal.response}` : ''}</small>}
          </div>
          {appeal.status === 'pending' && <div className="flag-box">
            <input placeholder="Javob / sabab" value={responses[appeal.id] ?? ''} onChange={(e) => setResponses((current) => ({ ...current, [appeal.id]: e.target.value }))} />
            <button type="button" className="results-primary" onClick={() => act(resolveAppeal(appeal.id, 'accepted', responses[appeal.id] ?? ''), appeal.kind === 'attendance' ? 'Apellyatsiya qabul qilindi, qatnaşiş tiklandi (KPI hisobga olinadi).' : 'Apellyatsiya qabul qilindi.')}>Qabul qiliş</button>
            <button type="button" onClick={() => act(resolveAppeal(appeal.id, 'rejected', responses[appeal.id] ?? ''), 'Apellyatsiya rad etildi.')}>Rad etiş</button>
          </div>}
        </li>)}
      </ul>
    </section>}

    {open && <div className="results-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <ModalEffects onClose={() => setOpen(false)} />
      <form className="results-form results-modal" role="dialog" aria-modal="true" aria-labelledby="event-modal-title" onSubmit={submit}>
        <div className="results-modal-head"><h2 id="event-modal-title">Yangi tadbir</h2><button type="button" className="results-close" aria-label="Yopiş" onClick={() => setOpen(false)}><X size={18} /></button></div>
        {formError && <p className="results-alert" role="alert">{formError}</p>}
        <div className="results-grid">
          <label>Nomi<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
          <label>Sana<DayInput min={new Date().toISOString().slice(0, 10)} value={form.date} onChange={(v) => setForm({ ...form, date: v })} required /></label>
          <label>Vaqt<TimeInput value={form.time} onChange={(value) => setForm({ ...form, time: value })} /></label>
          <label>Joy<input value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} /></label>
          <FileUpload kind="image" label="Afişa (ixtiyoriy)" value={form.imageUrl} onChange={(url) => setForm({ ...form, imageUrl: url })} aspect="aspect-[3/4]" />
        </div>
        <label>Tavsif<textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <h2 style={{ marginTop: 12 }}>Rollar</h2>
        {roles.map((role, index) => <div key={index} className="event-role-row">
          <input placeholder="Rol nomi (masalan: Boşlovçi)" value={role.name} onChange={(e) => updateRole(index, { name: e.target.value })} />
          <label>KPI (ming söm)<input type="number" min={1} value={role.kpi} onChange={(e) => updateRole(index, { kpi: Number(e.target.value) })} /></label>
          <label>Örin<input type="number" min={1} value={role.slots} onChange={(e) => updateRole(index, { slots: Number(e.target.value) })} /></label>
          <button type="button" className="results-close" aria-label="Rolni öçiriş" disabled={roles.length === 1} onClick={() => setRoles((current) => current.filter((_, i) => i !== index))}><Trash2 size={16} /></button>
        </div>)}
        <button type="button" className="results-secondary" onClick={() => setRoles((current) => [...current, emptyRole()])}><Plus size={14} /> Rol qöşiş</button>
        <button type="submit" className="results-primary" style={{ marginTop: 12 }}>Tadbirni yaratiş</button>
      </form>
    </div>}
  </div>;
}
