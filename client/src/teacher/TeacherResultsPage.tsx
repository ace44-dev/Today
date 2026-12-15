import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, FileText, Plus, Trophy, Upload } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { getTeacherDashboard, getTeacherGroup, type TeacherGroup } from '../services/teacherApi';
import { addResult, checkResultFile, markWarningsRead, RESULT_FILE_ACCEPT, RESULT_TYPES, typeById, type ResultTypeId } from '../results/resultsStore';
import { useResults } from '../results/useResults';
import { getMyKpiRules } from '../services/kpiApi';
import TpModal from './TpModal';
import './tp.css';

const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = { studentName: '', groupName: '', typeId: 'cefr' as ResultTypeId, score: '', organization: '', certificateNo: '', examDate: today(), note: '' };
const dateLabel = (iso: string) => { const date = new Date(`${iso}T12:00:00`); return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`; };

export default function TeacherResultsPage() {
  const user = getAdminUser();
  const teacherId = user?.id ?? 0;
  const { results, warnings } = useResults();
  const [groups, setGroups] = useState<TeacherGroup[]>([]);
  const [students, setStudents] = useState<string[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => { getTeacherDashboard().then((data) => setGroups(data.groups)).catch(() => setGroups([])); }, []);

  useEffect(() => {
    const group = groups.find((item) => item.name === form.groupName);
    if (!group) { setStudents([]); return undefined; }
    let alive = true;
    getTeacherGroup(group.id).then((data) => { if (alive) setStudents(data.students.map((student) => student.fullName)); }).catch(() => { if (alive) setStudents([]); });
    return () => { alive = false; };
  }, [form.groupName, groups]);

  const myResults = useMemo(() => results.filter((result) => result.teacherId === teacherId), [results, teacherId]);
  const myWarnings = useMemo(() => warnings.filter((warning) => warning.teacherId === teacherId), [warnings, teacherId]);
  const unread = myWarnings.filter((warning) => !warning.read);
  const totalKpi = myResults.reduce((sum, result) => sum + (result.flag ? 0 : result.kpi), 0);
  // Natija turi (va daraja) bo'yicha KPI summasini superadmin belgilaydi (KPI qoidalari); ming so'mda ko'rsatiladi.
  const [rules, setRules] = useState<{ key: string; amount: number; levels: { label: string; amount: number }[] }[] | null>(null);
  useEffect(() => {
    let alive = true;
    getMyKpiRules().then((items) => { if (alive) setRules(items.filter((rule) => rule.key.startsWith('result_'))); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  const levelsOf = (id: ResultTypeId) => rules?.find((rule) => rule.key === `result_${id}`)?.levels ?? [];
  const rateOf = (id: ResultTypeId, score = '') => {
    const rule = rules?.find((item) => item.key === `result_${id}`);
    if (!rule) return 0;
    if (rule.levels.length > 0) return Math.round((rule.levels.find((level) => level.label.toLowerCase() === score.trim().toLowerCase())?.amount ?? 0) / 1000);
    return Math.round(rule.amount / 1000);
  };
  const formLevels = levelsOf(form.typeId);
  const kpiPreview = rateOf(form.typeId, form.score);

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) { setForm((current) => ({ ...current, [key]: value })); }

  function pickFile(selected: File | undefined) {
    setError('');
    if (!selected) { setFile(null); return; }
    const problem = checkResultFile(selected);
    if (problem) { setFile(null); setFileKey((key) => key + 1); setError(problem); return; }
    setFile(selected);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    setError(''); setNotice('');
    if (!user) { setError('Qayta kiring.'); return; }
    setSaving(true);
    const result = await addResult({ ...form, file });
    setSaving(false);
    if (!result.ok) { setError(result.error); return; }
    setNotice(`Natija saqlandi. +${kpiPreview} KPI berildi.`);
    setForm({ ...emptyForm, examDate: today() });
    setFile(null); setFileKey((key) => key + 1); setOpen(false);
  }

  function openModal() { setError(''); setNotice(''); setOpen(true); }

  return <div className="tp-page tp-narrow">
    <header className="tp-head tp-head-row">
      <div>
        <h1>Natijalar</h1>
        <p>{myResults.length ? `${myResults.length} ta natija · jami ${totalKpi} KPI` : 'O‘quvchilar natijalarini yuklang, har biri uchun KPI beriladi'}</p>
      </div>
      <button type="button" className="tp-btn is-primary" onClick={openModal}><Plus size={16} /> Natija kiritish</button>
    </header>

    {notice && <p className="tp-notice" role="status">{notice}</p>}

    {myWarnings.length > 0 && <section className={`tp-warn ${unread.length ? 'is-new' : ''}`} aria-label="Ogohlantirishlar">
      <div className="tp-warn-head">
        <h2><AlertTriangle size={16} /> Ogohlantirishlar {unread.length > 0 && <span className="tp-count-badge">{unread.length} yangi</span>}</h2>
        {unread.length > 0 && <button type="button" className="tp-btn" onClick={() => void markWarningsRead(teacherId)}>O‘qildi</button>}
      </div>
      <ul>{myWarnings.map((warning) => <li key={warning.id} className={warning.read ? '' : 'is-new'}><p>{warning.message}</p><small>{new Date(warning.createdAt).toLocaleString('uz-UZ')}</small></li>)}</ul>
    </section>}

    {myResults.length === 0 ? <div className="tp-card"><div className="tp-empty">
      <Trophy size={24} /><b>Hali natija yuklanmagan</b><span>Sertifikat yoki olimpiada natijasini fayli bilan kiriting, KPI avtomatik hisoblanadi.</span>
      <button type="button" className="tp-btn is-primary" onClick={openModal}><Plus size={16} /> Birinchi natijani kiritish</button>
    </div></div> : <div className="tp-card tp-reslist" role="table" aria-label="Yuklangan natijalar">
      <div className="tp-reshead" role="row"><span>O‘quvchi</span><span>Natija</span><span>Sana</span><span>KPI</span><span /></div>
      {myResults.map((result) => <div key={result.id} role="row" className={`tp-res ${result.flag ? 'is-flagged' : ''}`}>
        <div className="tp-res-student"><strong>{result.studentName}</strong><small>{result.groupName || 'Guruh ko‘rsatilmagan'}</small></div>
        <div className="tp-res-type"><strong>{typeById(result.typeId).label}</strong><small>{result.score}{result.organization ? ` · ${result.organization}` : ''}{result.certificateNo ? ` · №${result.certificateNo}` : ''}</small></div>
        <div className="tp-res-date">{dateLabel(result.examDate)}</div>
        <div className="tp-res-kpi">{result.flag ? <span className="tp-chip is-missing">Bekor qilindi</span> : <span className="tp-chip is-live">+{result.kpi} KPI</span>}</div>
        <div className="tp-res-file">{result.file && <a className="tp-btn" href={result.file.url} target="_blank" rel="noreferrer"><FileText size={15} /> Fayl</a>}</div>
        {result.flag && <p className="tp-res-reason"><AlertTriangle size={14} /> Noto‘g‘ri deb topildi: {result.flag.reason}</p>}
      </div>)}
    </div>}

    {open && <TpModal title="Yangi natija" onClose={() => setOpen(false)} wide>
      <form className="tp-form" onSubmit={submit}>
        {error && <p className="tp-alert" role="alert">{error}</p>}
        <div className="tp-form-grid">
          <label className="tp-field">Guruh
            <select value={form.groupName} onChange={(event) => { update('groupName', event.target.value); update('studentName', ''); }}>
              <option value="">Tanlanmagan</option>
              {groups.map((group) => <option key={group.id} value={group.name}>{group.name}</option>)}
            </select>
          </label>
          <label className="tp-field">O‘quvchi (ism-familiya)
            <input value={form.studentName} onChange={(event) => update('studentName', event.target.value)} list="tp-result-students" required autoComplete="off" placeholder={students.length ? 'Ro‘yxatdan tanlang yoki yozing' : ''} />
            <datalist id="tp-result-students">{students.map((name) => <option key={name} value={name} />)}</datalist>
          </label>
          <label className="tp-field">Natija turi
            <select value={form.typeId} onChange={(event) => setForm((current) => ({ ...current, typeId: event.target.value as ResultTypeId, score: '' }))}>
              {RESULT_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}{rules && levelsOf(type.id).length === 0 ? ` (+${rateOf(type.id)} KPI)` : ''}</option>)}
            </select>
          </label>
          <label className="tp-field">{formLevels.length > 0 ? 'Daraja' : 'Ball yoki daraja'}
            {formLevels.length > 0 ? (
              <select value={form.score} onChange={(event) => update('score', event.target.value)} required>
                <option value="">Darajani tanlang</option>
                {formLevels.map((level) => <option key={level.label} value={level.label}>{level.label} (+{Math.round(level.amount / 1000)} KPI)</option>)}
              </select>
            ) : (
              <input value={form.score} onChange={(event) => update('score', event.target.value)} placeholder="masalan: B2 yoki 6.5" required />
            )}
          </label>
          <label className="tp-field">Bergan tashkilot
            <input value={form.organization} onChange={(event) => update('organization', event.target.value)} placeholder="masalan: British Council" />
          </label>
          <label className="tp-field">Sertifikat raqami
            <input value={form.certificateNo} onChange={(event) => update('certificateNo', event.target.value)} />
          </label>
          <label className="tp-field">Natija olingan sana
            <input type="date" max={today()} value={form.examDate} onChange={(event) => update('examDate', event.target.value)} required />
          </label>
          <label className="tp-field">Fayl (rasm 5 MB gacha yoki PDF 20 MB gacha)
            <input key={fileKey} type="file" className="tp-file" accept={RESULT_FILE_ACCEPT} onChange={(event) => pickFile(event.target.files?.[0])} />
          </label>
        </div>
        <label className="tp-field">Izoh
          <textarea rows={2} value={form.note} onChange={(event) => update('note', event.target.value)} />
        </label>
        <p className="tp-hint">Kiritilgan ma’lumot tekshiriladi. Noto‘g‘ri bo‘lsa, KPI bekor qilinadi va sizga ogohlantirish yuboriladi.</p>
        <footer className="tp-modal-foot">
          <button type="button" className="tp-btn" onClick={() => setOpen(false)}>Bekor qilish</button>
          <button type="submit" className="tp-btn is-primary" disabled={saving}><Upload size={16} /> {saving ? 'Saqlanmoqda…' : `Saqlash (+${kpiPreview} KPI)`}</button>
        </footer>
      </form>
    </TpModal>}
  </div>;
}
