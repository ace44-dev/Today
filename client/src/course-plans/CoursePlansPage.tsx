import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, BookOpenCheck, Check, Download, FileUp, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import {
  confirmCoursePlan, getCoursePlan, importCoursePlan, listCoursePlans, saveCoursePlanUnits,
  type CoursePlan, type CoursePlanSummary, type PlanStatus, type PlanUnit,
} from '../services/coursePlansApi';
import './course-plans.css';

const STATUS_TEXT: Record<PlanStatus, string> = { none: 'Yuklanmagan', draft: 'Qoralama', active: 'Tasdiqlangan' };
const MAX_FILE_MB = 5;

type Row = { key: string; id?: number; title: string; level: number | null };

let rowCounter = 0;
const toRows = (units: CoursePlan['units']): Row[] => units.map((unit) => ({ key: `u${unit.id}`, id: unit.id, title: unit.title, level: unit.level }));
const sameRows = (a: Row[], b: Row[]) => a.length === b.length && a.every((row, index) => row.id === b[index].id && row.title === b[index].title && row.level === b[index].level);
const toUnits = (rows: Row[]): PlanUnit[] => rows.filter((row) => row.title.trim()).map((row) => ({ id: row.id, title: row.title.trim(), level: row.level }));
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
    } catch (cause) { setError(fail(cause, 'Fanlar ro‘yxatini yuklab bo‘lmadi.')); setSubjects([]); }
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);

  useEffect(() => {
    if (!selected) { setPlan(null); setRows([]); return; }
    let cancelled = false;
    setBusy('load'); setError(''); setNotice(''); setReplaceFile(null);
    getCoursePlan(selected)
      .then((next) => { if (!cancelled) { setPlan(next); setRows(toRows(next.units)); } })
      .catch((cause) => { if (!cancelled) setError(fail(cause, 'Rejani yuklab bo‘lmadi.')); })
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
    if (dirty && !window.confirm('Saqlanmagan o‘zgarishlar bor. Baribir boshqa faniga o‘tilsinmi?')) return;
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
  function addRow() { rowCounter += 1; setRows((current) => [...current, { key: `n${rowCounter}`, title: '', level: null }]); }

  function chooseFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    setError(''); setNotice('');
    if (file.size > MAX_FILE_MB * 1024 * 1024) { setError(`Fayl ${MAX_FILE_MB} MB dan oshmasligi kerak.`); return; }
    if (!/\.(xlsx|pdf)$/i.test(file.name)) { setError('Faqat Excel (.xlsx) yoki PDF fayl yuklash mumkin.'); return; }
    if (rows.length > 0 || dirty) setReplaceFile(file); else void runImport(file);
  }

  async function runImport(file: File) {
    setReplaceFile(null); setBusy('import'); setError(''); setNotice('');
    try {
      const next = await importCoursePlan(selected, file);
      apply(next);
      setNotice(`${next.units.length} ta mavzu o‘qildi. Tekshirib, kerak bo‘lsa tuzating va tasdiqlang.${/\.pdf$/i.test(file.name) ? ' PDF dan o‘qishda AI adashishi mumkin.' : ''}`);
    } catch (cause) { setError(fail(cause, 'Faylni o‘qib bo‘lmadi.')); }
    finally { setBusy(''); }
  }

  async function save(thenConfirm: boolean) {
    setBusy(thenConfirm ? 'confirm' : 'save'); setError(''); setNotice('');
    try {
      let next = dirty ? await saveCoursePlanUnits(selected, toUnits(rows)) : plan!;
      if (thenConfirm) next = await confirmCoursePlan(selected);
      apply(next);
      setNotice(thenConfirm ? 'Reja tasdiqlandi.' : 'Saqlandi.');
    } catch (cause) { setError(fail(cause, 'Saqlab bo‘lmadi.')); }
    finally { setBusy(''); }
  }

  const levelHint = rows.some((row) => row.level !== null);
  const working = busy !== '' && busy !== 'load';

  return <div className="cp-page">
    <header className="cp-head">
      <div>
        <h1><BookOpenCheck size={22} /> Kurs rejasi</h1>
        <p>{readOnly ? 'Fanlar bo‘yicha o‘qituvchilar tasdiqlagan mavzular ro‘yxati.' : 'Fan uchun butun reja bitta ro‘yxat. Guruhlar shu rejadan boradi.'}</p>
      </div>
      <button type="button" className="cp-icon" onClick={() => void loadList()} aria-label="Yangilash" title="Yangilash"><RefreshCw size={16} /></button>
    </header>

    {error && <p className="cp-alert" role="alert">{error}</p>}

    {subjects === null && !error && <div className="cp-skeleton" aria-busy="true"><i /><i /><i /></div>}
    {subjects && subjects.length === 0 && !error && <div className="cp-empty"><b>Fanlar yo‘q</b><span>{readOnly ? 'Hali hech bir fan uchun guruh ochilmagan.' : 'Sizga biriktirilgan guruh bo‘lmagani uchun fan ko‘rinmaydi.'}</span></div>}

    {subjects && subjects.length > 0 && <div className="cp-layout">
      <nav className="cp-subjects" aria-label="Fanlar">
        {subjects.map((item) => <button key={item.subject} type="button" className={`cp-subject${item.subject === selected ? ' is-on' : ''}`} onClick={() => pickSubject(item.subject)} aria-current={item.subject === selected}>
          <b>{item.subject}</b>
          <span className={`cp-badge is-${item.status}`}>{STATUS_TEXT[item.status]}</span>
          <small>{item.unitCount ? `${item.unitCount} ta mavzu` : 'Reja yo‘q'}</small>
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
                {dirty && <span className="cp-meta is-warn">Saqlanmagan o‘zgarish bor</span>}
              </p>
            </div>
            {!readOnly && <div className="cp-actions">
              <a className="cp-btn" href={sampleUrl} download title="Excel namuna: ustunlar va yozilish tartibi"><Download size={16} />Namuna fayl</a>
              <input ref={fileInput} type="file" accept=".xlsx,.pdf" hidden onChange={(event) => chooseFile(event.target.files?.[0])} />
              <button type="button" className="cp-btn" disabled={working} onClick={() => fileInput.current?.click()}><FileUp size={16} />{busy === 'import' ? 'O‘qilmoqda…' : rows.length ? 'Qayta yuklash' : 'Reja yuklash'}</button>
              <button type="button" className="cp-btn" disabled={working || !dirty} onClick={() => void save(false)}><Save size={16} />{busy === 'save' ? 'Saqlanmoqda…' : 'Saqlash'}</button>
              <button type="button" className="cp-btn is-primary" disabled={working || cleanCount === 0 || (status === 'active' && !dirty)} onClick={() => void save(true)}><Check size={16} />{busy === 'confirm' ? 'Tasdiqlanmoqda…' : status === 'active' ? 'Saqlash' : 'Tasdiqlash'}</button>
            </div>}
          </div>

          {notice && <p className="cp-notice" role="status">{notice}</p>}
          {replaceFile && <div className="cp-confirm" role="alertdialog" aria-label="Rejani almashtirish">
            <span>Hozirgi {rows.length} ta mavzu «{replaceFile.name}» dagi mavzular bilan almashtiriladi. Jurnalga ulangan mavzular nomi bo‘yicha saqlanadi. Davom etamizmi?</span>
            <div><button type="button" className="cp-btn" onClick={() => setReplaceFile(null)}>Bekor qilish</button><button type="button" className="cp-btn is-primary" onClick={() => void runImport(replaceFile)}>Almashtirish</button></div>
          </div>}

          {rows.length === 0 ? <div className="cp-empty">
            <b>{readOnly ? 'Bu fan uchun reja hali yuklanmagan' : 'Reja hali yuklanmagan'}</b>
            <span>{readOnly ? 'O‘qituvchi yuklagach, mavzular shu yerda chiqadi.' : 'Excel (.xlsx) yoki PDF yuklang: har mavzu alohida qatorda bo‘lsin. Excel da birinchi qatorga «Mavzu» (ixtiyoriy «Daraja») deb yozing. Yoki mavzularni qo‘lda qo‘shing.'}</span>
            {!readOnly && <button type="button" className="cp-btn" onClick={addRow}><Plus size={16} />Mavzu qo‘shish</button>}
          </div> : readOnly ? <ol className="cp-readlist">
            {rows.map((row, index) => <li key={row.key}><i>{index + 1}</i><span>{row.title}</span>{row.level !== null && <em>{row.level}-daraja</em>}</li>)}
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
                  <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Yuqoriga" title="Yuqoriga"><ArrowUp size={15} /></button>
                  <button type="button" onClick={() => move(index, 1)} disabled={index === rows.length - 1} aria-label="Pastga" title="Pastga"><ArrowDown size={15} /></button>
                  <button type="button" className="is-danger" onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))} aria-label="O‘chirish" title="O‘chirish"><Trash2 size={15} /></button>
                </span>
              </li>)}
            </ol>
            <div className="cp-foot">
              <button type="button" className="cp-btn" onClick={addRow}><Plus size={16} />Mavzu qo‘shish</button>
              <span>{cleanCount} ta mavzu{rows.length !== cleanCount ? ` · ${rows.length - cleanCount} ta bo‘sh qator saqlanmaydi` : ''}</span>
            </div>
          </>}
        </>}
      </section>
    </div>}
  </div>;
}
