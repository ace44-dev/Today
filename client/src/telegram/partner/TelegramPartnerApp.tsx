import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, UserPlus, Users } from 'lucide-react';
import BirthDateInput from '../../components/BirthDateInput';
import { Empty, List, Loading, Notice, Row, ScreenHeader, Section, TabBar } from '../mobile/ui';
import { haptic, telegram, useTelegramChrome } from '../mobile/telegramChrome';
import { addPartnerLeads, partnerLeads, partnerMe, PartnerApiError, savePartnerProfile, type PartnerLead, type PartnerMe, type PartnerStage } from './partnerApi';
import './partner.css';

type Tab = 'add' | 'list';
const FALLBACK_COURSES = ['Ingliz tili', 'Rus tili', 'Matematika', 'IELTS'];

const STAGE: Record<PartnerStage, { label: string; tone: 'mute' | 'warn' | 'danger' | 'ok' }> = {
  new: { label: 'Yangi', tone: 'mute' },
  contacting: { label: 'Boğlanilmoqda', tone: 'warn' },
  rejected: { label: 'Rad etdi', tone: 'danger' },
  visited: { label: 'Markazga keldi', tone: 'ok' },
  enrolled: { label: 'Öqişga yozildi', tone: 'ok' },
  paid: { label: 'Mukofot yozildi', tone: 'ok' },
};

const sum = (value: number) => `${Math.round(value).toLocaleString('ru-RU').replace(/,/g, ' ')} söm`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Tashkent' });
const birth = (iso: string | null) => (iso ? iso.split('-').reverse().join('.') : null);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('');

/** @todayhamkorbot ichidagi ilova: hamkor o'quvchi qo'shadi va o'zi chaqirganlarning holatini kuzatadi. */
export default function TelegramPartnerApp() {
  useTelegramChrome();
  const initData = telegram()?.initData ?? '';
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get('view') === 'list' ? 'list' : 'add'));
  const [me, setMe] = useState<PartnerMe | null>(null);
  const [leads, setLeads] = useState<PartnerLead[] | null>(null);
  const [gate, setGate] = useState<string | null>(initData ? null : 'Bu ilova faqat @todayhamkorbot içida oçiladi.');

  const reload = useCallback(async () => {
    try {
      const [profile, list] = await Promise.all([partnerMe(initData), partnerLeads(initData)]);
      setMe(profile);
      setLeads(list);
    } catch (error) {
      setGate(error instanceof PartnerApiError ? error.message : 'Internet aloqasini tekşirib, ilovani qayta oçing.');
    }
  }, [initData]);

  useEffect(() => { if (initData) void reload(); }, [initData, reload]);

  if (gate) return <main className="m-app"><ScreenHeader eyebrow="Today Hamkor" title="Hamkor ilovasi" /><Notice tone="error">{gate}</Notice></main>;
  if (!me || !leads) return <main className="m-app"><Loading /></main>;
  if (me.needsProfile) {
    return <main className="m-app"><ScreenHeader eyebrow="Today Hamkor" title="Xuş kelibsiz!" /><ProfileForm initData={initData} me={me} onSaved={() => { void reload(); }} /></main>;
  }

  return (
    <main className="m-app">
      <ScreenHeader eyebrow="Today Hamkor" title={me.fullName} aside={<span className="m-avatar" aria-hidden>{initials(me.fullName)}</span>} />
      <section className="pa-wallet" aria-label="Hamyon">
        <div>
          <span>Hamyonda</span>
          <strong>{sum(me.wallet.balance)}</strong>
        </div>
        <p>{me.reward > 0 ? <>Har öquvchi uçun <b>{sum(me.reward)}</b>: u öqişga yozilib, birinchi oyni tölaganda yoziladi.</> : 'Mukofot summasi hali belgilanmagan.'}</p>
      </section>
      {tab === 'add'
        ? <AddTab initData={initData} me={me} onAdded={() => { void reload(); }} onShowList={() => setTab('list')} />
        : <ListTab me={me} leads={leads} onAdd={() => setTab('add')} />}
      <TabBar
        active={tab}
        onChange={(id) => { haptic.tap(); setTab(id as Tab); }}
        tabs={[
          { id: 'add', label: 'Qöşiş', icon: <UserPlus size={22} aria-hidden /> },
          { id: 'list', label: 'Öquvchilarim', icon: <Users size={22} aria-hidden /> },
        ]}
      />
    </main>
  );
}

const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
/** Joriy oy va keyingi 5 oy: "qaysi oyda kelmoqchi" tanlovi. */
function nextMonths(): { value: string; label: string }[] {
  const now = new Date();
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    return { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: `${MONTHS[d.getMonth()]} ${d.getFullYear()}` };
  });
}
type ChildDraft = { fullName: string; course: string; birthDate: string };
const emptyDraft = (course: string): ChildDraft => ({ fullName: '', course, birthDate: '' });
/** "Ism Familiya" → ism va familiya (bitta so'z bo'lsa faqat ism). */
const splitName = (full: string) => { const [first, ...rest] = full.trim().split(/\s+/); return { firstName: first ?? '', lastName: rest.join(' ') }; };

/** Hamkorlik anketasi: botda raqam ulangandan keyin bir marta. */
function ProfileForm({ initData, me, onSaved }: { initData: string; me: PartnerMe; onSaved: () => void }) {
  const [form, setForm] = useState({
    fullName: me.fullName, birthYear: me.profile.birthYear ? String(me.profile.birthYear) : '',
    address: me.profile.address ?? '', profession: me.profile.profession ?? '', workplace: me.profile.workplace ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (Object.values(form).some((v) => !v.trim())) { setError('Hamma maydonni töldiring.'); return; }
    setBusy(true);
    try {
      await savePartnerProfile(initData, { ...form, birthYear: Number(form.birthYear) });
      haptic.success();
      onSaved();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : 'Saqlanmadi. Qayta urinib köring.');
    } finally { setBusy(false); }
  };

  return (
    <form className="pa-form" onSubmit={submit} noValidate>
      <Section title="Hamkorlik anketasi">
        <p className="pa-lead">TODAY TA’LIM bilan hamkorlik qilişga qiziqiş bildirganingiz uçun rahmat! Markazga yangi öquvçilarni tavsiya qiliş orqali qöşimça daromad olasiz. Avval özingiz haqingizda qisqa ma’lumot qoldiring.</p>
        <div className="pa-fields">
          <label className="pa-field"><span>Ismingiz va familiyangiz</span><input value={form.fullName} onChange={set('fullName')} autoComplete="name" maxLength={160} /></label>
          <label className="pa-field"><span>Tuğilgan yilingiz</span><input value={form.birthYear} onChange={set('birthYear')} inputMode="numeric" placeholder="Masalan, 1990" maxLength={4} /></label>
          <label className="pa-field"><span>Qayerdansiz? (Yaşaş manzilingiz)</span><input value={form.address} onChange={set('address')} placeholder="Masalan, Şovot tumani" maxLength={200} /></label>
          <label className="pa-field"><span>Kasbingiz</span><input value={form.profession} onChange={set('profession')} placeholder="Masalan, öqituvçi" maxLength={120} /></label>
          <label className="pa-field"><span>Hozirgi iş joyingiz</span><input value={form.workplace} onChange={set('workplace')} placeholder="Masalan, 12-maktab" maxLength={160} /></label>
        </div>
      </Section>
      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" className="m-btn is-block pa-submit" disabled={busy}>{busy ? 'Saqlanmoqda…' : 'Saqlaş va davom etiş'}</button>
    </form>
  );
}

function AddTab({ initData, me, onAdded, onShowList }: { initData: string; me: PartnerMe; onAdded: () => void; onShowList: () => void }) {
  const courses = me.courses.length ? me.courses : FALLBACK_COURSES;
  const months = nextMonths();
  const [children, setChildren] = useState<ChildDraft[]>([emptyDraft('')]);
  const [phone, setPhone] = useState('');
  const [filialId, setFilialId] = useState(me.filials.length === 1 ? String(me.filials[0].id) : '');
  const [month, setMonth] = useState(months[0].value);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  const update = (index: number, patch: Partial<ChildDraft>) => setChildren((list) => list.map((child, i) => (i === index ? { ...child, ...patch } : child)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (children.some((child) => child.fullName.trim().length < 2)) { setError('Har bir öquvçining ism-familiyasini yozing.'); return; }
    if (children.some((child) => !child.course)) { setError('Qiziqayotgan fanini tanlang.'); return; }
    if (phone.replace(/\D/g, '').length < 9) { setError('Telefon raqamini töliq yozing.'); return; }
    if (!filialId) { setError('Qaysi filialga kelmoqçiligini tanlang.'); return; }
    setBusy(true);
    try {
      const result = await addPartnerLeads(initData, {
        phone, filialId: Number(filialId), month, note: note.trim() || undefined,
        children: children.map((child) => ({ ...splitName(child.fullName), course: child.course, birthDate: child.birthDate || undefined })),
      });
      haptic.success();
      setDone(result.count);
      setChildren([emptyDraft('')]); setPhone(''); setNote('');
      onAdded();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : 'Saqlanmadi. Qayta urinib köring.');
    } finally {
      setBusy(false);
    }
  };

  if (done !== null) {
    return <Section title="Öquvchi qöşiş">
      <Notice tone="success">{done > 1 ? `${done} ta öquvchi qöşildi.` : 'Öquvchi qöşildi.'} Sotuv bölimi tez orada u bilan boğlanadi.</Notice>
      <div className="pa-actions">
        <button type="button" className="m-btn is-block" onClick={() => setDone(null)}><Plus size={18} aria-hidden /> Yana qöşiş</button>
        <button type="button" className="m-btn is-soft is-block" onClick={onShowList}>Öquvchilarimni köriş</button>
      </div>
    </Section>;
  }

  return (
    <form className="pa-form" onSubmit={submit} noValidate>
      {children.map((child, index) => (
        <Section key={index} title={children.length > 1 ? `${index + 1}-öquvchi` : 'Öquvchi'}
          aside={children.length > 1 ? <button type="button" className="pa-remove" onClick={() => setChildren((list) => list.filter((_, i) => i !== index))} aria-label={`${index + 1}-öquvchini olib taşlaş`}><Trash2 size={16} aria-hidden /> Olib taşlaş</button> : undefined}>
          <div className="pa-fields">
            <label className="pa-field"><span>Ism-familiyasi</span>
              <input value={child.fullName} onChange={(e) => update(index, { fullName: e.target.value })} placeholder="Masalan, Aziza Karimova" autoComplete="off" maxLength={160} />
            </label>
            <label className="pa-field"><span>Qiziqayotgan fani (tili)</span>
              <select value={child.course} onChange={(e) => update(index, { course: e.target.value })}>
                <option value="">Tanlang</option>
                {courses.map((title) => <option key={title} value={title}>{title}</option>)}
              </select>
            </label>
            <div className="pa-field pa-birth">
              <span>Tuğilgan kuni <em>(ixtiyoriy)</em></span>
              <BirthDateInput value={child.birthDate} onChange={(iso) => update(index, { birthDate: iso })} inputClassName="pa-birth-input" labelClassName="pa-birth-label" />
            </div>
          </div>
        </Section>
      ))}
      {children.length < 5 && (
        <button type="button" className="pa-more" onClick={() => setChildren((list) => [...list, emptyDraft(list[list.length - 1]?.course ?? '')])}>
          <Plus size={18} aria-hidden /> Yana farzand qöşiş
        </button>
      )}

      <Section title="Boğlaniş va kelişi">
        <div className="pa-fields">
          <label className="pa-field"><span>Öquvchining telefon raqami</span>
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" autoComplete="off" maxLength={30} />
          </label>
          <label className="pa-field"><span>Qaysi filialga kelmoqçi</span>
            <select value={filialId} onChange={(e) => setFilialId(e.target.value)}>
              <option value="">Tanlang</option>
              {me.filials.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <label className="pa-field"><span>Qaçon (qaysi oyda) kelmoqçi</span>
            <select value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </label>
          <label className="pa-field"><span>Izoh <em>(ixtiyoriy)</em></span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qaçon qöng‘iroq qiliş qulay" rows={2} maxLength={900} />
          </label>
        </div>
      </Section>

      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" className="m-btn is-block pa-submit" disabled={busy}>{busy ? 'Yuborilmoqda…' : children.length > 1 ? `${children.length} ta öquvchini yuboriş` : 'Yuboriş'}</button>
      <p className="pa-hint">Öquvchi markazga özi kelib qolsa ham, ismi va telefoni böyiça sizniki bölib qoladi.</p>
    </form>
  );
}

function ListTab({ me, leads, onAdd }: { me: PartnerMe; leads: PartnerLead[]; onAdd: () => void }) {
  return (
    <>
      <section className="pa-funnel" aria-label="Natijalar">
        <div><b>{me.funnel.leads}</b><small>Jami</small></div>
        <div><b>{me.funnel.visited}</b><small>Markazga keldi</small></div>
        <div><b>{me.funnel.registered}</b><small>Öqişga yozildi</small></div>
      </section>
      <Section title="Öquvchilarim">
        {leads.length === 0
          ? <>
            <Empty title="Hali öquvchi yöq" text="Birinchi öquvchini qöşing yoki havolangizni tanişlaringizga yuboring." />
            <button type="button" className="m-btn is-block" onClick={onAdd}><UserPlus size={18} aria-hidden /> Öquvchi qöşiş</button>
          </>
          : <List>
            {leads.map((lead) => {
              const stage = STAGE[lead.stage];
              const meta = [`Qöşildi ${shortDate(lead.createdAt)}`, birth(lead.birthDate) && `tuğilgan ${birth(lead.birthDate)}`].filter(Boolean).join(', ');
              return <Row key={lead.id} title={lead.name} meta={meta} muted={lead.stage === 'rejected'}
                after={<span className={`pa-stage is-${stage.tone}`}>{lead.stage === 'paid' && lead.reward !== null ? `${sum(lead.reward)}${lead.rewardPaid ? ', olingan' : ''}` : stage.label}</span>} />;
            })}
          </List>}
      </Section>
    </>
  );
}
