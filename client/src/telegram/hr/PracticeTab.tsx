import { useCallback, useEffect, useState } from 'react';
import { haptic } from '../mobile/telegramChrome';
import ExamSheet from './ExamSheet';
import CourseSheet from './CourseSheet';
import { assetUrl } from '../../services/siteApi';
import { formatIsoDate } from '../../services/dates';
import { hrExamPractice, hrGuides, hrPractice, hrPracticeCheck, hrPracticeStart, hrStartExamPractice, type HrGuideItem, type HrPracticeCheck, type HrPracticeExam, type HrPracticeItem, type HrPracticePaper } from './hrApi';

type Run = { paperId: number; title: string; items: HrPracticeItem[] };

/** Mashq: bölimingiz testlarini istalgan vaqt ishlang. Natija saqlanmaydi, har savoldan keyin to'g'ri javob ko'rsatiladi. */
export default function PracticeTab({ token }: { token: string }) {
  const [papers, setPapers] = useState<HrPracticePaper[] | null>(null);
  const [exams, setExams] = useState<HrPracticeExam[]>([]);
  const [examAttempt, setExamAttempt] = useState<number | null>(null);
  const [run, setRun] = useState<Run | null>(null);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState<HrPracticeCheck | null>(null);
  const [right, setRight] = useState(0);
  const [graded, setGraded] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [guides, setGuides] = useState<HrGuideItem[]>([]);
  const [guide, setGuide] = useState<number | null>(null);
  /** O'qiş bo'limi ikkiga bo'lingan: tepada almashtirgich (Maşq / Yo'riqnoma), pastda tanlangani. */
  const [view, setView] = useState<'practice' | 'guides'>('practice');

  useEffect(() => { hrPractice(token).then(setPapers).catch((e: Error) => { setError(e.message); setPapers([]); }); }, [token]);
  useEffect(() => { hrExamPractice(token).then(setExams).catch(() => setExams([])); }, [token, examAttempt]);
  useEffect(() => { hrGuides(token).then(setGuides).catch(() => setGuides([])); }, [token, guide]);

  const beginExam = async (paper: HrPracticeExam) => {
    setBusy(true); setError('');
    try { setExamAttempt((await hrStartExamPractice(token, paper.id)).attemptId); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const begin = async (paper: Pick<HrPracticePaper, 'id'>) => {
    setBusy(true); setError('');
    try {
      const started = await hrPracticeStart(token, paper.id);
      setRun({ paperId: paper.id, title: started.title, items: started.items });
      setIndex(0); setText(''); setPicked(null); setChecked(null); setRight(0); setGraded(0); setDone(false);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const check = useCallback(async (answer: string) => {
    if (!run || checked) return;
    setBusy(true); setError('');
    try {
      const result = await hrPracticeCheck(token, run.paperId, run.items[index].qid, answer);
      setChecked(result); haptic.tap();
      if (result.correct !== null) { setGraded((n) => n + 1); if (result.correct) setRight((n) => n + 1); }
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, [run, checked, index, token]);

  const next = () => {
    if (!run) return;
    if (index === run.items.length - 1) { setDone(true); return; }
    setIndex(index + 1); setText(''); setPicked(null); setChecked(null);
  };
  const close = () => { setRun(null); setDone(false); };

  if (run && done) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label="Mashq yakuni">
        <div className="hr-quiz-result">
          <p className="hr-quiz-kicker">Mashq · {run.title}</p>
          <p className="hr-quiz-score">{graded ? `${right} / ${graded}` : 'Tayyor'}</p>
          <p className="hr-quiz-line">{graded ? 'to‘g‘ri javob. Bu natija hisobga kirmaydi.' : 'Bu natija hisobga kirmaydi.'}{graded < run.items.length ? ' Yozma savollar ballanmaydi.' : ''}</p>
        </div>
        <div className="hr-quiz-actions">
          <button className="hr-go in" onClick={() => { const p = papers?.find((x) => x.id === run.paperId); if (p) void begin(p); }} disabled={busy}>Yana ishlaş</button>
          <button className="hr-quiz-ghost" onClick={close}>Yopiş</button>
        </div>
      </div>
    );
  }

  if (run) {
    const item = run.items[index];
    const isText = item.kind !== 'mcq';
    const last = index === run.items.length - 1;
    return (
      <div className="hr-sheet light" role="dialog" aria-label={`Mashq: ${run.title}`}>
        <div className="hr-quiz-top">
          <span>{index + 1} / {run.items.length}</span>
          <button className="hr-quiz-ghost" onClick={close}>Chiqiş</button>
          <div className="hr-quiz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={run.items.length} aria-valuenow={index + 1}>
            <i style={{ width: `${((index + 1) / run.items.length) * 100}%` }} />
          </div>
        </div>
        <div className="hr-quiz-body">
          {item.level && <span className="hr-quiz-tag">{item.level}</span>}
          <h2 className="hr-quiz-q">{item.text}</h2>
          {item.imageUrl && <img className="hr-quiz-img" src={item.imageUrl} alt="" />}
          {item.kind === 'short' && (
            <input className="hr-quiz-text" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} disabled={!!checked}
              placeholder="Javobingizni yozing" aria-label="Javob" autoComplete="off" />
          )}
          {item.kind === 'open' && (
            <textarea className="hr-quiz-text area" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} disabled={!!checked}
              placeholder="Javobingizni yozing" aria-label="Yozma javob" rows={7} />
          )}
          {!isText && (
            <div className="hr-quiz-options" role="radiogroup" aria-label="Variantlar">
              {item.options.map((option, i) => {
                const state = checked ? (option === checked.correctAnswer ? ' right' : option === picked ? ' wrong' : '') : picked === option ? ' on' : '';
                return (
                  <button key={i} role="radio" aria-checked={picked === option} className={`hr-quiz-opt${state}`} disabled={!!checked || busy}
                    onClick={() => { setPicked(option); void check(option); }}>
                    <span>{String.fromCharCode(65 + i)}</span>{option}
                  </button>
                );
              })}
            </div>
          )}
          {checked && (
            <div className={`hr-quiz-fb${checked.correct === true ? ' ok' : checked.correct === false ? ' no' : ''}`} role="status">
              {checked.correct === true && <b>To‘g‘ri!</b>}
              {checked.correct === false && <b>Noto‘g‘ri.{checked.correctAnswer ? ` To‘g‘ri javob: ${checked.correctAnswer}` : ''}</b>}
              {checked.correct === null && <b>Namuna javob{checked.sample ? `: ${checked.sample}` : ' ko‘rsatilmagan'}</b>}
              {checked.explanation && <em>{checked.explanation}</em>}
            </div>
          )}
          {error && <p className="hr-note" role="alert">{error}</p>}
        </div>
        <div className="hr-quiz-nav">
          <span />
          {!checked && isText
            ? <button className="hr-quiz-next" onClick={() => void check(text)} disabled={busy || (item.kind === 'short' && !text.trim())}>Tekşiriş</button>
            : <button className="hr-quiz-next" onClick={next} disabled={!checked}>{last ? 'Yakunlaş' : 'Keyingisi'}</button>}
        </div>
      </div>
    );
  }

  const newGuides = guides.filter((g) => (g.exam?.today && (g.exam.status === 'pending' || g.exam.status === 'started')) || (g.done === 0 && g.lessonCount > 0)).length;

  return (
    <section className="hr-leave">
      <h2 className="hr-leave-title">O‘qiş</h2>
      <div className="hr-seg" role="tablist" aria-label="O‘qiş bölimlari">
        <button role="tab" aria-selected={view === 'practice'} className={view === 'practice' ? 'on' : ''} onClick={() => { haptic.tap(); setView('practice'); }}>Maşq</button>
        <button role="tab" aria-selected={view === 'guides'} className={view === 'guides' ? 'on' : ''} onClick={() => { haptic.tap(); setView('guides'); }}>
          Yo‘riqnoma{newGuides > 0 && <i aria-label={`${newGuides} ta yangi`}>{newGuides}</i>}
        </button>
      </div>
      {view === 'guides' && (
        <>
          <p className="hr-sub">Işingiz uçun kurslar: video darslar, qöllanmalar va testlar. Asosiy kurs oxirida imtihon böladi.</p>
          {guides.length === 0 && <p className="hr-sub hr-learn-empty">Hozircha siz uçun kurs yöq.</p>}
          <ul className="hr-guide-list big">
            {guides.map((g) => {
              const pct = g.lessonCount ? Math.round((g.done / g.lessonCount) * 100) : 0;
              const examNow = g.exam?.today && (g.exam.status === 'pending' || g.exam.status === 'started');
              return (
                <li key={g.id}>
                  <button className="hr-guide-card" onClick={() => { haptic.tap(); setGuide(g.id); }}>
                    <span className="hr-guide-thumb">
                      {g.coverUrl ? <img src={assetUrl(g.coverUrl)} alt="" loading="lazy" /> : <span aria-hidden="true">🎓</span>}
                    </span>
                    <span className="hr-guide-meta">
                      <b>{g.title}</b>
                      <span>{g.kind === 'main' ? 'Asosiy kurs' : 'Ommaviy kurs'} · {g.done} / {g.lessonCount} dars</span>
                      <span className="hr-course-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                      {g.exam && (
                        <span className={`hr-course-chip ${examNow ? 'now' : g.exam.passed ? 'ok' : g.exam.status === 'done' || g.exam.status === 'missed' ? 'bad' : ''}`}>
                          {examNow ? 'Bugun imtihon' : g.exam.status === 'done' ? `Imtihon: ${g.exam.percent} %` : g.exam.status === 'missed' ? 'Imtihon topşirilmadi' : `Imtihon: ${formatIsoDate(g.exam.examDate)}`}
                        </span>
                      )}
                    </span>
                    {g.done === 0 && g.lessonCount > 0 && !examNow && <span className="hr-guide-new">Yangi</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {view === 'practice' && (
        <>
          <p className="hr-sub">Bölimingiz testlarini istalgan vaqt işlang. Natija hisobga kirmaydi, xatolaringizni darhol körasiz.</p>
          {error && <p className="hr-error">{error}</p>}
          {papers === null && <p className="hr-sub">Yuklanmoqda…</p>}
          {papers && papers.length === 0 && exams.length === 0 && !error && <p className="hr-sub">Hozircha mashq uçun nashr qilingan test yöq.</p>}
          <ul className="hr-practice-list">
            {(papers ?? []).map((p) => (
              <li key={p.id} className="hr-practice-card">
                <div>
                  <b>{p.title}</b>
                  <span>{p.questions} savol · {p.purpose === 'hiring' ? 'Ishga qabul testi' : 'Davriy test'}</span>
                </div>
                <button onClick={() => void begin(p)} disabled={busy}>Boşlaş</button>
              </li>
            ))}
          </ul>
          {exams.length > 0 && (
            <>
              <h3 className="hr-leave-title">Oylik fan imtihonlari</h3>
              <p className="hr-sub">Imtihondagi varaqlarni oldindan ishlab körasiz. Natija hisobga kirmaydi.</p>
              <ul className="hr-practice-list">
                {exams.map((p) => (
                  <li key={p.id} className="hr-practice-card">
                    <div>
                      <b>{p.title}</b>
                      <span>{p.subject}{p.durationMin ? ` · ${p.durationMin} daq` : ''}{p.tries > 0 ? ` · ${p.tries} marta ishlangan${p.best !== null ? `, eng yaxşisi ${p.best} %` : ''}` : ' · yangi'}</span>
                    </div>
                    <button onClick={() => void beginExam(p)} disabled={busy}>Boşlaş</button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {examAttempt !== null && <ExamSheet token={token} attemptId={examAttempt} practice onClose={() => setExamAttempt(null)} />}
      {guide && (
        <CourseSheet token={token} courseId={guide} onClose={() => setGuide(null)} />
      )}
    </section>
  );
}
