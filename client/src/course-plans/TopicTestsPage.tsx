import { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../admin/ui';
import { ListChecks, RefreshCw } from 'lucide-react';
import { getCoursePlan, listCoursePlans, type CoursePlan, type CoursePlanSummary, type TopicTestState } from '../services/coursePlansApi';
import TopicTestsDialog from './TopicTestsDialog';
import './course-plans.css';

const LEVELS = [1, 2, 3] as const;
const fail = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);
const testOf = (tests: TopicTestState[] | undefined, level: number) => tests?.find((t) => t.level === level);
const ready = (tests: TopicTestState[] | undefined, level: number) => { const t = testOf(tests, level); return Boolean(t && t.published && t.questions > 0); };
const allReady = (tests: TopicTestState[] | undefined) => LEVELS.every((level) => ready(tests, level));

/**
 * Mavzular asosida 3 darajali uy vazifasi testlari. Mavzularning o'zi "Mavzular" sahifasida kiritiladi,
 * bu yerda faqat har mavzuga 1, 2, 3-daraja testi tuziladi va nashr qilinadi.
 */
export default function TopicTestsPage() {
  const [subjects, setSubjects] = useState<CoursePlanSummary[] | null>(null);
  const [selected, setSelected] = useState('');
  const [plan, setPlan] = useState<CoursePlan | null>(null);
  const [error, setError] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [open, setOpen] = useState<{ id: number; title: string; level: number } | null>(null);

  const loadList = useCallback(async () => {
    try {
      const list = (await listCoursePlans()).filter((item) => item.unitCount > 0);
      setSubjects(list);
      setSelected((current) => (current && list.some((item) => item.subject === current) ? current : list[0]?.subject ?? ''));
    } catch (cause) { setError(fail(cause, 'Fanlar röyxatini yuklab bölmadi.')); setSubjects([]); }
  }, []);
  useEffect(() => { void loadList(); }, [loadList]);

  const loadPlan = useCallback(async (subject: string) => {
    if (!subject) { setPlan(null); return; }
    try { setError(''); setPlan(await getCoursePlan(subject)); }
    catch (cause) { setError(fail(cause, 'Mavzularni yuklab bölmadi.')); }
  }, []);
  useEffect(() => { setPlan(null); void loadPlan(selected); }, [selected, loadPlan]);

  const units = plan?.units ?? [];
  const readyCount = units.filter((unit) => allReady(unit.tests)).length;
  const shown = onlyMissing ? units.filter((unit) => !allReady(unit.tests)) : units;

  return <div className="cp-page">
    <PageHeader icon={<ListChecks size={20} />} title="Mavzu testlari"
      description="Har mavzu uçun 3 darajali uy vazifasi testi. Mavzular «Mavzular» bölimida (kurs rejasi) kiritiladi."
      actions={<button type="button" className="cp-icon" onClick={() => { void loadList(); void loadPlan(selected); }} aria-label="Yangilaş" title="Yangilaş"><RefreshCw size={16} /></button>} />

    {error && <p className="cp-alert" role="alert">{error}</p>}
    {subjects === null && !error && <div className="cp-skeleton" aria-busy="true"><i /><i /><i /></div>}
    {subjects && subjects.length === 0 && !error && <div className="cp-empty"><b>Mavzular yöq</b><span>Avval «Mavzular» bölimida fan mavzulari kiritiladi, keyin şu yerda testlar tuziladi.</span></div>}

    {subjects && subjects.length > 0 && <div className="cp-layout">
      <nav className="cp-subjects" aria-label="Fanlar">
        {subjects.map((item) => <button key={item.subject} type="button" className={`cp-subject${item.subject === selected ? ' is-on' : ''}`} onClick={() => setSelected(item.subject)} aria-current={item.subject === selected}>
          <b>{item.subject}</b>
          <small>{item.unitCount} ta mavzu</small>
        </button>)}
      </nav>

      <section className="cp-panel">
        {!plan ? <div className="cp-skeleton"><i /><i /></div> : <>
          <div className="cp-panel-head">
            <div>
              <h2>{plan.subject}</h2>
              <p><span className={`cp-ready-badge ${units.length > 0 && readyCount === units.length ? 'is-ok' : ''}`}>{units.length} ta mavzudan {readyCount} tasi tayyor</span></p>
            </div>
            <label className="cp-filter"><input type="checkbox" checked={onlyMissing} onChange={(event) => setOnlyMissing(event.target.checked)} /> Faqat testi yetişmaganlar</label>
          </div>

          {shown.length === 0 ? <div className="cp-empty"><b>Hammasi tayyor</b><span>Bu fandagi har mavzuning 3 darajali testi nashr qilingan.</span></div>
            : <ol className="cp-topics">
              {shown.map((unit) => <li key={unit.id}>
                <i>{unit.position}</i>
                <div>
                  <b>{unit.title}</b>
                  {unit.howToTeach && <span><em>Maqsad:</em> {unit.howToTeach}</span>}
                  {unit.doneCriteria && <span><em>Ötiş mezoni:</em> {unit.doneCriteria}</span>}
                  <div className="cp-ready">
                    {LEVELS.map((level) => {
                      const t = testOf(unit.tests, level);
                      const state = ready(unit.tests, level) ? 'is-ok' : t && t.questions > 0 ? 'is-draft' : 'is-miss';
                      const text = ready(unit.tests, level) ? `${t!.questions} savol ✓` : t && t.questions > 0 ? `${t.questions} savol · nashr qilinmagan` : 'test tuzing';
                      return <button key={level} type="button" className={`cp-chip ${state}`} onClick={() => setOpen({ id: unit.id, title: unit.title, level })}>{level}-daraja: {text}</button>;
                    })}
                  </div>
                </div>
              </li>)}
            </ol>}
        </>}
      </section>
    </div>}

    {open && <TopicTestsDialog unitId={open.id} title={open.title} initialLevel={open.level} onClose={() => { setOpen(null); void loadPlan(selected); }} />}
  </div>;
}
