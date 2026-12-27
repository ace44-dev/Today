import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2, UserPlus, Users } from 'lucide-react';
import BirthDateInput from '../../components/BirthDateInput';
import { getCourses } from '../../services/api';
import { Empty, List, Loading, Notice, Row, ScreenHeader, Section, TabBar } from '../mobile/ui';
import { haptic, telegram, useTelegramChrome } from '../mobile/telegramChrome';
import { addPartnerLeads, partnerLeads, partnerMe, PartnerApiError, type PartnerChild, type PartnerLead, type PartnerMe, type PartnerStage } from './partnerApi';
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
const emptyChild = (course: string): PartnerChild => ({ firstName: '', lastName: '', birthDate: '', course });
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
        ? <AddTab initData={initData} onAdded={() => { void reload(); }} onShowList={() => setTab('list')} />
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

function AddTab({ initData, onAdded, onShowList }: { initData: string; onAdded: () => void; onShowList: () => void }) {
  const [courses, setCourses] = useState<string[]>(FALLBACK_COURSES);
  const [children, setChildren] = useState<PartnerChild[]>([emptyChild('')]);
  const [phone, setPhone] = useState('');
  const [extraPhone, setExtraPhone] = useState('');
  const [parentName, setParentName] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);

  useEffect(() => {
    getCourses().then((list) => { if (Array.isArray(list) && list.length) setCourses(list.map((item) => item.title)); }).catch(() => undefined);
  }, []);

  const update = (index: number, patch: Partial<PartnerChild>) => setChildren((list) => list.map((child, i) => (i === index ? { ...child, ...patch } : child)));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (children.some((child) => child.firstName.trim().length < 2)) { setError('Har bir öquvchining ismini yozing.'); return; }
    if (children.some((child) => !child.birthDate)) { setError('Tuğilgan kunni töliq yozing: kun, oy va yil.'); return; }
    if (phone.replace(/\D/g, '').length < 9) { setError('Ota-onaning telefon raqamini töliq yozing.'); return; }
    setBusy(true);
    try {
      const result = await addPartnerLeads(initData, {
        phone, extraPhone: extraPhone || undefined, parentName: parentName || undefined, note: note || undefined,
        children: children.map((child) => ({ ...child, firstName: child.firstName.trim(), lastName: child.lastName.trim(), course: child.course || '' })),
      });
      haptic.success();
      setDone(result.count);
      setChildren([emptyChild('')]); setPhone(''); setExtraPhone(''); setParentName(''); setNote('');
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
      <Notice tone="success">{done > 1 ? `${done} ta öquvchi qöşildi.` : 'Öquvchi qöşildi.'} Sotuv bölimi tez orada ota-onasi bilan boğlanadi.</Notice>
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
            <label className="pa-field"><span>Ismi</span>
              <input value={child.firstName} onChange={(e) => update(index, { firstName: e.target.value })} placeholder="Masalan, Aziza" autoComplete="off" maxLength={80} />
            </label>
            <label className="pa-field"><span>Familiyasi <em>(ixtiyoriy)</em></span>
              <input value={child.lastName} onChange={(e) => update(index, { lastName: e.target.value })} placeholder="Masalan, Karimova" autoComplete="off" maxLength={80} />
            </label>
            <div className="pa-field pa-birth">
              <span>Tuğilgan kuni</span>
              <BirthDateInput required value={child.birthDate} onChange={(iso) => update(index, { birthDate: iso })} inputClassName="pa-birth-input" labelClassName="pa-birth-label" />
            </div>
            <label className="pa-field"><span>Qaysi kurs <em>(ixtiyoriy)</em></span>
              <select value={child.course} onChange={(e) => update(index, { course: e.target.value })}>
                <option value="">Hali bilmaydi</option>
                {courses.map((title) => <option key={title} value={title}>{title}</option>)}
              </select>
            </label>
          </div>
        </Section>
      ))}
      {children.length < 5 && (
        <button type="button" className="pa-more" onClick={() => setChildren((list) => [...list, emptyChild(list[list.length - 1]?.course ?? '')])}>
          <Plus size={18} aria-hidden /> Yana farzand qöşiş
        </button>
      )}

      <Section title="Ota-onasi">
        <div className="pa-fields">
          <label className="pa-field"><span>Telefon</span>
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 123 45 67" autoComplete="off" maxLength={30} />
          </label>
          <label className="pa-field"><span>Qöşimça telefon <em>(ixtiyoriy)</em></span>
            <input type="tel" inputMode="tel" value={extraPhone} onChange={(e) => setExtraPhone(e.target.value)} placeholder="+998 __ ___ __ __" autoComplete="off" maxLength={30} />
          </label>
          <label className="pa-field"><span>Ota-onasining ismi <em>(ixtiyoriy)</em></span>
            <input value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Masalan, Dilnoza opa" autoComplete="off" maxLength={120} />
          </label>
          <label className="pa-field"><span>Izoh <em>(ixtiyoriy)</em></span>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qaçon qöng‘iroq qiliş qulay, nimaga qiziqadi" rows={3} maxLength={1000} />
          </label>
        </div>
      </Section>

      {error && <Notice tone="error">{error}</Notice>}
      <button type="submit" className="m-btn is-block pa-submit" disabled={busy}>{busy ? 'Yuborilmoqda…' : children.length > 1 ? `${children.length} ta öquvchini yuboriş` : 'Yuboriş'}</button>
      <p className="pa-hint">Öquvchi markazga özi kelib qolsa ham, tuğilgan kuni va ismi böyiça sizniki bölib qoladi.</p>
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
