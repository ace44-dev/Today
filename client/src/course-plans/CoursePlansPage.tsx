import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Check, Download, FileUp, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import {
  confirmCoursePlan, getCoursePlan, importCoursePlan, listCoursePlans, saveCoursePlanUnits,
  type CoursePlan, type CoursePlanSummary, type PlanStatus, type PlanUnit,
} from '../services/coursePlansApi';
import './course-plans.css';
import TopicTestsDialog from './TopicTestsDialog';
import { getAdminUser } from '../services/auth';

const STATUS_TEXT: Record<PlanStatus, string> = { none: 'Yuklanmagan', draft: 'Qoralama', active: 'Tasdiqlangan' };
const MAX_FILE_MB = 5;

type Row = { key: string; id?: number; title: string; level: number | null; howToTeach: string; doneCriteria: string };

let rowCounter = 0;
const toRows = (units: CoursePlan['units']): Row[] => units.map((unit) => ({ key: `u${unit.id}`, id: unit.id, title: unit.title, level: unit.level, howToTeach: unit.howToTeach ?? '', doneCriteria: unit.doneCriteria ?? '' }));
const sameRows = (a: Row[], b: Row[]) => a.length === b.length && a.every((row, index) => row.id === b[index].id && row.title === b[index].title && row.level === b[index].level
  && row.howToTeach === b[index].howToTeach && row.doneCriteria === b[index].doneCriteria);
const toUnits = (rows: Row[]): PlanUnit[] => rows.filter((row) => row.title.trim()).map((row) => ({ id: row.id, title: row.title.trim(), level: row.level, howToTeach: row.howToTeach.trim(), doneCriteria: row.doneCriteria.trim() }));
const fail = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const dateText = (iso: string | null) => {
  const date = iso ? new Date(iso.replace(' ', 'T')) : null;
  return date && !Number.isNaN(date.getTime()) ? `${date.getDate()} ${MONTHS[date.getMonth()]}` : '';
};

/**
 * Fan bo'yicha kurs rejasi. O'qituvchi yuklaydi, tahrirlaydi va tasdiqlaydi; menejer (readOnly) faqat ko'radi.
 */
export default function CoursePlansPage({ readOnly = false, sampleUrl = '/namuna-kurs-rejasi.xlsx' }: { readOnly?: boolean; sampleUrl?: string }) {
  const [subjects, setSubjects] = useState<CoursePlanSummary[] | null>(null);
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState<CoursePlan | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'' | 'load' | 'import' | 'save' | 'confirm'>('');
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const saved = useMemo(() => (plan ? toRows(plan.units) : []), [plan]);
  const dirty = !!plan && !sameRows(saved, rows);
  const cleanCount = rows.filter((row) => row.title.trim()).length;
  const status: PlanStatus = plan?.status ?? 'none';

  const loadList = useCallback(async () => {
    try {
      const list = await listCoursePlans();
      setSubjects(list);
      setSelected((current) => (current && list.some((item) => item.subject === current) ? current : list[0]?.subject ?? ''));
    } catch (cause) { setError(fail(cause, 'Fanlar röyxatini yuklab bölmadi.')); setSubjects([]); }
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);

  useEffect(() => {
    if (!selected) { setPlan(null); setRows([]); return; }
    let cancelled = false;
    setBusy('load'); setError(''); setNotice(''); setReplaceFile(null);
    getCoursePlan(selected)
      .then((next) => { if (!cancelled) { setPlan(next); setRows(toRows(next.units)); } })
      .catch((cause) => { if (!cancelled) setError(fail(cause, 'Rejani yuklab bölmadi.')); })
      .finally(() => { if (!cancelled) setBusy(''); });
    return () => { cancelled = true; };
  }, [selected]);

  function apply(next: CoursePlan) {
    setPlan(next); setRows(toRows(next.units));
    setSubjects((current) => current?.map((item) => (item.subject === next.subject
      ? { ...item, status: next.status, unitCount: next.units.length, sourceName: next.sourceName, updatedAt: next.updatedAt } : item)) ?? current);
  }

  function pickSubject(subject: string) {
    if (subject === selected) return;
    if (dirty && !window.confirm('Saqlanmagan özgarişlar bor. Baribir boşqa faniga ötilsinmi?')) return;
    setSelected(subject);
  }

  function update(key: string, patch: Partial<Row>) { setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row))); }
  function move(index: number, delta: number) {
    setRows((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }
  const [guideOpen, setGuideOpen] = useState<string | null>(null);
  // Uy vazifasi testlarini faqat examiner va superadmin kiritadi.
  const canTests = ['examiner', 'superadmin'].includes(getAdminUser()?.role ?? '');
  const [testsFor, setTestsFor] = useState<{ id: number; title: string } | null>(null);
  function addRow() { rowCounter += 1; setRows((current) => [...current, { key: `n${rowCounter}`, title: '', level: null, howToTeach: '', doneCriteria: '' }]); }

  function chooseFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    setError(''); setNotice('');
    if (file.size > MAX_FILE_MB * 1024 * 1024) { setError(`Fayl ${MAX_FILE_MB} MB dan oşmasligi kerak.`); return; }
    if (!/\.(xlsx|pdf)$/i.test(file.name)) { setError('Faqat Excel (.xlsx) yoki PDF fayl yuklaş mumkin.'); return; }
    if (rows.length > 0 || dirty) setReplaceFile(file); else void runImport(file);
  }

  async function runImport(file: File) {
    setReplaceFile(null); setBusy('import'); setError(''); setNotice('');
    try {
      const next = await importCoursePlan(selected, file);
      apply(next);
      setNotice(`${next.units.length} ta mavzu öqildi. Tekşirib, kerak bölsa tuzating va tasdiqlang.${/\.pdf$/i.test(file.name) ? ' PDF dan öqişda AI adaşişi mumkin.' : ''}`);
    } catch (cause) { setError(fail(cause, 'Faylni öqib bölmadi.')); }
    finally { setBusy(''); }
  }

  async function save(thenConfirm: boolean) {
    setBusy(thenConfirm ? 'confirm' : 'save'); setError(''); setNotice('');
    try {
      let next = dirty ? await saveCoursePlanUnits(selected, toUnits(rows)) : plan!;
      if (thenConfirm) next = await confirmCoursePlan(selected);
      apply(next);
      setNotice(thenConfirm ? 'Reja tasdiqlandi.' : 'Saqlandi.');
    } catch (cause) { setError(fail(cause, 'Saqlab bölmadi.')); }
    finally { setBusy(''); }
  }

  const levelHint = rows.some((row) => row.level !== null);
  const working = busy !== '' && busy !== 'load';

  return <div className="cp-page">
    <header className="cp-head">
      <div>
        <h1><BookOpenCheck size={22} /> Kurs rejasi</h1>
        <p>{readOnly ? 'Fanlar böyiça öqituvçilar tasdiqlagan mavzular röyxati.' : 'Fan uçun butun reja bitta röyxat. Guruhlar şu rejadan boradi.'}</p>
      </div>
      <button type="button" className="cp-icon" onClick={() => void loadList()} aria-label="Yangilaş" title="Yangilaş"><RefreshCw size={16} /></button>
    </header>

    {error && <p className="cp-alert" role="alert">{error}</p>}

    {subjects === null && !error && <div className="cp-skeleton" aria-busy="true"><i /><i /><i /></div>}
    {subjects && subjects.length === 0 && !error && <div className="cp-empty"><b>Fanlar yöq</b><span>{readOnly ? 'Hali heç bir fan uçun guruh oçilmagan.' : 'Sizga biriktirilgan guruh bölmagani uçun fan körinmaydi.'}</span></div>}

    {subjects && subjects.length > 0 && <div className="cp-layout">
      <nav className="cp-subjects" aria-label="Fanlar">
        {subjects.map((item) => <button key={item.subject} type="button" className={`cp-subject${item.subject === selected ? ' is-on' : ''}`} onClick={() => pickSubject(item.subject)} aria-current={item.subject === selected}>
          <b>{item.subject}</b>
          <span className={`cp-badge is-${item.status}`}>{STATUS_TEXT[item.status]}</span>
          <small>{item.unitCount ? `${item.unitCount} ta mavzu` : 'Reja yöq'}</small>
        </button>)}
      </nav>

      <section className="cp-panel" aria-busy={busy === 'load'}>
        {!plan ? <div className="cp-skeleton"><i /><i /></div> : <>
          <div className="cp-panel-head">
            <div>
              <h2>{plan.subject}</h2>
              <p>
                <span className={`cp-badge is-${status}`}>{STATUS_TEXT[status]}</span>
                {plan.sourceName && <span className="cp-meta">{plan.sourceName}</span>}
                {plan.updatedAt && <span className="cp-meta">{dateText(plan.updatedAt)}</span>}
                {dirty && <span className="cp-meta is-warn">Saqlanmagan özgariş bor</span>}
              </p>
            </div>
            {!readOnly && <div className="cp-actions">
              <a className="cp-btn" href={sampleUrl} download title="Excel namuna: ustunlar va yoziliş tartibi"><Download size={16} />Namuna fayl</a>
              <input ref={fileInput} type="file" accept=".xlsx,.pdf" hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
              <button type="button" className="cp-btn" disabled={working} onClick={() => fileInput.current?.click()}><FileUp size={16} />{busy === 'import' ? 'Öqilmoqda…' : rows.length ? 'Qayta yuklaş' : 'Reja yuklaş'}</button>
              <button type="button" className="cp-btn" disabled={working || !dirty} onClick={() => void save(false)}><Save size={16} />{busy === 'save' ? 'Saqlanmoqda…' : 'Saqlaş'}</button>
              <button type="button" className="cp-btn is-primary" disabled={working || cleanCount === 0 || (status === 'active' && !dirty)} onClick={() => void save(true)}><Check size={16} />{busy === 'confirm' ? 'Tasdiqlanmoqda…' : status === 'active' ? 'Saqlaş' : 'Tasdiqlaş'}</button>
            </div>}
          </div>

          {notice && <p className="cp-notice" role="status">{notice}</p>}
          {replaceFile && <div className="cp-confirm" role="alertdialog" aria-label="Rejani almaştiriş">
            <span>Hozirgi {rows.length} ta mavzu «{replaceFile.name}» dagi mavzular bilan almaştiriladi. Jurnalga ulangan mavzular nomi böyiça saqlanadi. Davom etamizmi?</span>
            <div><button type="button" className="cp-btn" onClick={() => setReplaceFile(null)}>Bekor qiliş</button><button type="button" className="cp-btn is-primary" onClick={() => void runImport(replaceFile)}>Almaştiriş</button></div>
          </div>}

          {rows.length === 0 ? <div className="cp-empty">
            <b>{readOnly ? 'Bu fan uçun reja hali yuklanmagan' : 'Reja hali yuklanmagan'}</b>
            <span>{readOnly ? 'Öqituvçi yuklagaç, mavzular şu yerda çiqadi.' : 'Excel (.xlsx) yoki PDF yuklang: har mavzu alohida qatorda bölsin. Excel da birinçi qatorga «Mavzu» (ixtiyoriy «Daraja») deb yozing. Yoki mavzularni qölda qöşing.'}</span>
            {!readOnly && <button type="button" className="cp-btn" onClick={addRow}><Plus size={16} />Mavzu qöşiş</button>}
          </div> : readOnly ? <ol className="cp-readlist">
            {rows.map((row, index) => <li key={row.key}><i>{index + 1}</i><span>{row.title}{(row.howToTeach || row.doneCriteria) && <span className="cp-guide-read">
              {row.howToTeach && <span><b>Qanday ötiladi:</b> {row.howToTeach}</span>}
              {row.doneCriteria && <span><b>Ötilgan hisoblanadi:</b> {row.doneCriteria}</span>}
            </span>}</span>{row.level !== null && <em>{row.level}-daraja</em>}</li>)}
          </ol> : <>
            <div className="cp-listhead" aria-hidden="true"><span>№</span><span>Mavzu</span><span>{levelHint ? 'Daraja' : 'Daraja (ixtiyoriy)'}</span><span /></div>
            <ol className="cp-units">
              {rows.map((row, index) => <li key={row.key} className={row.title.trim() ? '' : 'is-blank'}>
                <i>{index + 1}</i>
                <input value={row.title} maxLength={240} placeholder="Mavzu nomi" aria-label={`${index + 1}-mavzu nomi`} onChange={(event) => update(row.key, { title: event.target.value })} />
                <select value={row.level ?? ''} aria-label={`${index + 1}-mavzu darajasi`} onChange={(event) => update(row.key, { level: event.target.value ? Number(event.target.value) : null })}>
                  <option value="">—</option>{[1, 2, 3, 4].map((level) => <option key={level} value={level}>{level}</option>)}
                </select>
                <span className="cp-row-actions">
                  <button type="button" className={row.howToTeach || row.doneCriteria ? 'is-on' : ''} onClick={() => setGuideOpen((k) => (k === row.key ? null : row.key))} aria-expanded={guideOpen === row.key}
                    aria-label="Qanday ötiladi va qaçon ötilgan hisoblanadi" title="Qanday ötiladi va qaçon ötilgan hisoblanadi"><BookOpenCheck size={15} /></button>
                  {canTests && row.id && <button type="button" className="cp-tests-btn" onClick={() => setTestsFor({ id: row.id!, title: row.title })} title="3 darajali uy vazifasi testi">Test</button>}
                  <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Yuqoriga" title="Yuqoriga"><ArrowUp size={15} /></button>
                  <button type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label="Pastga" title="Pastga"><ArrowDown size={15} /></button>
                  <button type="button" className="is-danger" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} aria-label="Öçiriş" title="Öçiriş"><Trash2 size={15} /></button>
                </span>
                {guideOpen === row.key && <div className="cp-guide">
                  <label>Qanday ötiladi
                    <textarea value={row.howToTeach} maxLength={4000} rows={3} placeholder="Masalan: avval qoidani misollar bilan tuşuntiring, keyin juftlikda maşq, oxirida 5 ta savol" onChange={(event) => update(row.key, { howToTeach: event.target.value })} />
                  </label>
                  <label>Qaçon ötilgan hisoblanadi
                    <textarea value={row.doneCriteria} maxLength={4000} rows={2} placeholder="Masalan: öquvçilar 5 ta gapni xatosiz tuza olsa va uy vazifasi berilgan bölsa" onChange={(event) => update(row.key, { doneCriteria: event.target.value })} />
                  </label>
                </div>}
              </li>)}
            </ol>
            <div className="cp-foot">
              <button type="button" className="cp-btn" onClick={addRow}><Plus size={16} />Mavzu qöşiş</button>
              <span>{cleanCount} ta mavzu{rows.length !== cleanCount ? ` · ${rows.length - cleanCount} ta böş qator saqlanmaydi` : ''}</span>
            </div>
          </>}
        </>}
      </section>
    </div>}
    {testsFor && <TopicTestsDialog unitId={testsFor.id} title={testsFor.title} onClose={() => setTestsFor(null)} />}
  </div>;
}
