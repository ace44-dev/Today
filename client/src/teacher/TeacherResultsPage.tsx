import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, FileText, Plus, Upload, X } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { getTeacherDashboard, type TeacherGroup } from '../services/teacherApi';
import { addResult, markWarningsRead, readFileAsResult, RESULT_TYPES, typeById, type ResultFile, type ResultTypeId } from '../results/resultsStore';
import { useResults } from '../results/useResults';
import './teacher-results.css';

const today = () => new Date().toISOString().slice(0, 10);
const emptyForm = { studentName: '', groupName: '', typeId: 'cefr' as ResultTypeId, score: '', organization: '', certificateNo: '', examDate: today(), note: '' };

export default function TeacherResultsPage() {
  const user = getAdminUser();
  const teacherId = user?.id ?? 0;
  const { results, warnings } = useResults();
  const [groups, setGroups] = useState<TeacherGroup[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<ResultFile | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    getTeacherDashboard().then((data) => setGroups(data.groups)).catch(() => setGroups([]));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const myResults = useMemo(() => results.filter((result) => result.teacherId === teacherId), [results, teacherId]);
  const myWarnings = useMemo(() => warnings.filter((warning) => warning.teacherId === teacherId), [warnings, teacherId]);
  const unread = myWarnings.filter((warning) => !warning.read);
  const kpiPreview = typeById(form.typeId).kpi;

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function pickFile(selected: File | undefined) {
    setError('');
    if (!selected) { setFile(null); return; }
    try { setFile(await readFileAsResult(selected)); }
    catch (cause) { setFile(null); setFileKey((key) => key + 1); setError(cause instanceof Error ? cause.message : 'Faylni yuklab bo‘lmadi.'); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(''); setNotice('');
    if (!user) { setError('Qayta kiring.'); return; }
    const result = addResult({ ...form, teacherId, teacherName: user.fullName, file });
    if (!result.ok) { setError(result.error); return; }
    setNotice(`Natija saqlandi. +${kpiPreview} KPI berildi.`);
    setForm({ ...emptyForm, examDate: today() });
    setFile(null);
    setFileKey((key) => key + 1);
    setOpen(false);
  }

  function openModal() { setError(''); setNotice(''); setOpen(true); }

  return <div className="teacher-workspace-page results-page">
    <header className="teacher-page-heading">
      <div>
        <span className="teacher-page-eyebrow">O‘qituvchi ish joyi</span>
        <h1>Natijalar</h1>
        <p>O‘quvchilar olgan natijalarni fayli va to‘liq ma’lumoti bilan yuklang. Har bir natija uchun KPI beriladi.</p>
      </div>
      <button type="button" className="results-primary" onClick={openModal}><Plus size={17} /> Natija kiritish</button>
    </header>

    {notice && <p className="results-notice" role="status">{notice}</p>}

    {myWarnings.length > 0 && <section className="results-warnings" aria-label="Ogohlantirishlar">
      <h2><AlertTriangle size={18} /> Ogohlantirishlar {unread.length > 0 && <span className="results-badge">{unread.length} yangi</span>}</h2>
      <ul>{myWarnings.map((warning) => <li key={warning.id} className={warning.read ? '' : 'is-new'}>
        <p>{warning.message}</p><small>{new Date(warning.createdAt).toLocaleString('uz-UZ')}</small>
      </li>)}</ul>
      {unread.length > 0 && <button type="button" className="results-secondary" onClick={() => markWarningsRead(teacherId)}>O‘qildi deb belgilash</button>}
    </section>}

    {open && <div className="results-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
    <form className="results-form results-modal" role="dialog" aria-modal="true" aria-labelledby="results-modal-title" onSubmit={submit}>
      <div className="results-modal-head"><h2 id="results-modal-title">Yangi natija kiritish</h2><button type="button" className="results-close" aria-label="Yopish" onClick={() => setOpen(false)}><X size={18} /></button></div>
      {error && <p className="results-alert" role="alert">{error}</p>}
      <div className="results-grid">
        <label>O‘quvchi (ism-familiya)<input value={form.studentName} onChange={(e) => update('studentName', e.target.value)} required /></label>
        <label>Guruh
          <select value={form.groupName} onChange={(e) => update('groupName', e.target.value)}>
            <option value="">— tanlanmagan —</option>
            {groups.map((group) => <option key={group.id} value={group.name}>{group.name}</option>)}
          </select>
        </label>
        <label>Natija turi
          <select value={form.typeId} onChange={(e) => update('typeId', e.target.value as ResultTypeId)}>
            {RESULT_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label} (+{type.kpi} KPI)</option>)}
          </select>
        </label>
        <label>Ball / daraja<input value={form.score} onChange={(e) => update('score', e.target.value)} placeholder="masalan: B2 yoki 6.5" required /></label>
        <label>Bergan tashkilot<input value={form.organization} onChange={(e) => update('organization', e.target.value)} placeholder="masalan: British Council" /></label>
        <label>Sertifikat raqami<input value={form.certificateNo} onChange={(e) => update('certificateNo', e.target.value)} /></label>
        <label>Natija olingan sana<input type="date" max={today()} value={form.examDate} onChange={(e) => update('examDate', e.target.value)} required /></label>
        <label className="results-file">Fayl (rasm yoki PDF, 1,5 MB gacha)
          <input key={fileKey} type="file" accept="image/*,application/pdf" onChange={(e) => void pickFile(e.target.files?.[0])} />
        </label>
      </div>
      <label>Izoh<textarea rows={2} value={form.note} onChange={(e) => update('note', e.target.value)} /></label>
      <p className="results-hint">Kiritilgan ma’lumot tekshiriladi. Noto‘g‘ri bo‘lsa, KPI bekor qilinadi va sizga ogohlantirish yuboriladi.</p>
      <button type="submit" className="results-primary"><Upload size={17} /> Saqlash (+{kpiPreview} KPI)</button>
    </form>
    </div>}

    <section className="results-list">
      <h2>Yuklangan natijalar ({myResults.length})</h2>
      {myResults.length === 0 ? <p className="results-empty">Hali natija yuklanmagan.</p> : <ul>
        {myResults.map((result) => <li key={result.id} className={result.flag ? 'is-flagged' : ''}>
          <div>
            <strong>{result.studentName}</strong>
            <span>{typeById(result.typeId).label} · {result.score}{result.groupName ? ` · ${result.groupName}` : ''}</span>
            <small>{result.examDate}{result.organization ? ` · ${result.organization}` : ''}{result.certificateNo ? ` · №${result.certificateNo}` : ''}</small>
            {result.flag && <em>Noto‘g‘ri deb topildi: {result.flag.reason}</em>}
          </div>
          <div className="results-side">
            <b className={result.flag ? 'is-revoked' : ''}>{result.flag ? '0' : `+${result.kpi}`} KPI</b>
            {result.file && <a href={result.file.dataUrl} download={result.file.name}><FileText size={15} /> Fayl</a>}
          </div>
        </li>)}
      </ul>}
    </section>
  </div>;
}
