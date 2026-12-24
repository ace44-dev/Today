import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, ExternalLink, FileText, Image as ImageIcon, Lock, PlayCircle, X } from 'lucide-react';
import { guideVideo } from '../../lib/guideMedia';
import { assetUrl } from '../../services/siteApi';
import { formatIsoDate } from '../../services/dates';
import { hasNativeBack, haptic, telegram, useNativeBack } from '../mobile/telegramChrome';
import {
  hrCourse, hrCourseExamStart, hrCourseExamSubmit, hrLessonQuiz, hrLessonWatched,
  type HrCourse, type HrCourseExam, type HrCourseExamResult, type HrCourseExamRun, type HrCourseLesson, type HrQuizQuestion, type HrQuizResult,
} from './hrApi';

function openExternal(url: string) {
  const app = telegram();
  if (app?.openLink) app.openLink(url);
  else window.open(url, '_blank', 'noopener');
}
const absolute = (url: string) => new URL(assetUrl(url), window.location.origin).href;
const isImage = (url: string) => /\.(png|jpe?g|webp)$/i.test(url);

/** Kurs to'liq ekranda: darslar ketma-ket, dars ichida video, tavsif, fayllar va test; asosiy kursda yakuniy imtihon. */
export default function CourseSheet({ token, courseId, onClose }: { token: string; courseId: number; onClose: () => void }) {
  const [course, setCourse] = useState<HrCourse | null>(null);
  const [lessonId, setLessonId] = useState<number | null>(null);
  const [exam, setExam] = useState<HrCourseExam | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setCourse(await hrCourse(token, courseId)); setError(''); } catch (e) { setError((e as Error).message); }
  }, [token, courseId]);
  useEffect(() => { void load(); }, [load]);
  const back = useCallback(() => { if (exam) setExam(null); else if (lessonId) { setLessonId(null); void load(); } else onClose(); }, [exam, lessonId, load, onClose]);
  useNativeBack(!exam, back);

  const lesson = course?.lessons.find((l) => l.id === lessonId) ?? null;
  if (exam && course) return <CourseExam token={token} exam={exam} title={course.title} onClose={() => { setExam(null); void load(); }} />;

  const doneCount = course?.lessons.filter((l) => l.done).length ?? 0;
  const total = course?.lessons.length ?? 0;
  const next = course?.lessons.find((l) => l.unlocked && !l.done);

  return (
    <div className="hr-sheet light hr-course" role="dialog" aria-label={course?.title ?? 'Kurs'}>
      <div className="hr-sheet-bar">
        {hasNativeBack() ? <span /> : <button className="hr-ghost" onClick={back} aria-label={lesson ? 'Darslarga qaytiş' : 'Yopiş'}><X size={20} /></button>}
        <span>{lesson ? `${course!.lessons.indexOf(lesson) + 1}-dars` : 'Kurs'}</span>
        <span />
      </div>
      {error && <p className="hr-note" role="alert">{error}</p>}
      {!course ? <p className="hr-sub hr-learn-empty">Yuklanmoqda…</p> : lesson ? (
        <LessonView token={token} lesson={lesson} onChanged={load}
          onNext={() => { const i = course.lessons.indexOf(lesson); const n = course.lessons[i + 1]; setLessonId(n && n.unlocked ? n.id : null); }} />
      ) : (
        <div className="hr-guide-body">
          {course.coverUrl && <img className="hr-course-cover" src={assetUrl(course.coverUrl)} alt="" />}
          <span className={`hr-course-kind ${course.kind}`}>{course.kind === 'main' ? 'Asosiy kurs' : 'Ommaviy kurs'}</span>
          <h2 className="hr-guide-title">{course.title}</h2>
          {course.description && <p className="hr-sub">{course.description}</p>}
          <div className="hr-course-progress" aria-label={`${doneCount} / ${total} dars tugagan`}>
            <div><i style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }} /></div>
            <span>{doneCount} / {total} dars</span>
          </div>
          {next && (
            <button className="hr-go in compact hr-course-continue" onClick={() => { haptic.light(); setLessonId(next.id); }}>
              {doneCount === 0 ? 'Boşlaş' : 'Davom etiş'}: {next.title}
            </button>
          )}
          {course.exams.map((x) => <ExamCard key={x.id} exam={x} passPercent={course.passPercent} onStart={() => { haptic.light(); setExam(x); }} />)}
          <ol className="hr-lessons">
            {course.lessons.map((l, i) => (
              <li key={l.id}>
                <button disabled={!l.unlocked} onClick={() => { haptic.tap(); setLessonId(l.id); }} className={l.done ? 'done' : ''}>
                  <span className="hr-lesson-num" aria-hidden="true">{l.done ? <Check size={16} /> : l.unlocked ? i + 1 : <Lock size={14} />}</span>
                  <span className="hr-lesson-meta">
                    <b>{l.title}</b>
                    <span>{[l.videoUrl && 'video', l.files.length > 0 && `${l.files.length} fayl`, l.quizCount > 0 && (l.quizBest != null ? `test ${l.quizBest} %` : `${l.quizCount} ta savol`)].filter(Boolean).join(' · ') || 'matn'}</span>
                  </span>
                  {l.unlocked && <ChevronRight size={18} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ol>
          {course.lessons.some((l) => !l.unlocked) && <p className="hr-sub">Keyingi dars oldingisi tugagaç oçiladi.</p>}
        </div>
      )}
    </div>
  );
}

function ExamCard({ exam, passPercent, onStart }: { exam: HrCourseExam; passPercent: number | null; onStart: () => void }) {
  const active = exam.today && (exam.status === 'pending' || exam.status === 'started');
  return (
    <div className={`hr-course-exam ${exam.status === 'done' ? (exam.passed ? 'ok' : 'bad') : exam.status === 'missed' ? 'bad' : active ? 'now' : ''}`}>
      <p>
        Yakuniy imtihon: {formatIsoDate(exam.examDate)}
        <span>
          {exam.status === 'done' ? `Natija ${exam.percent} % · ${exam.passed ? 'ötdingiz' : 'ötolmadingiz'}`
            : exam.status === 'missed' ? 'Topşirilmadi'
              : active ? `Bugun. Bir urinish, ötiş ${passPercent ?? '—'} %.`
                : `Şu kuni oçiladi. Ötiş ${passPercent ?? '—'} %.`}
          {exam.note ? ` ${exam.note}` : ''}
        </span>
      </p>
      {active && <button onClick={onStart}>{exam.status === 'started' ? 'Davom etiş' : 'Boşlaş'}</button>}
    </div>
  );
}

function LessonView({ token, lesson, onChanged, onNext }: { token: string; lesson: HrCourseLesson; onChanged: () => Promise<void>; onNext: () => void }) {
  const video = guideVideo(lesson.videoUrl);
  const [watched, setWatched] = useState(lesson.watched || !video);
  const [quiz, setQuiz] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const sent = useRef(lesson.watched);

  const markWatched = useCallback(() => {
    if (sent.current) return;
    sent.current = true;
    setWatched(true);
    haptic.success();
    hrLessonWatched(token, lesson.id).then(() => onChanged()).catch(() => { sent.current = false; setWatched(false); });
  }, [token, lesson.id, onChanged]);
  useEffect(() => { if (!video && !lesson.watched) markWatched(); }, [video, lesson.watched, markWatched]);

  if (quiz) {
    return <LessonQuiz token={token} lesson={lesson} onClose={(finished) => { setQuiz(false); if (finished) void onChanged(); }} />;
  }

  return (
    <>
      <div className="hr-guide-body">
        {video?.kind === 'youtube' && <YoutubePlayer embed={video.embed} title={lesson.title} onDone={markWatched} />}
        {video?.kind === 'file' && (
          <div className="hr-guide-video">
            <video src={video.src} controls playsInline preload="metadata" onEnded={markWatched}
              onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration > 0 && v.currentTime / v.duration >= 0.9) markWatched(); }} />
          </div>
        )}
        {video?.kind === 'link' && (
          <button className="hr-guide-link" onClick={() => { haptic.tap(); openExternal(video.href); window.setTimeout(markWatched, 1500); }}>
            <ExternalLink size={16} aria-hidden="true" />Videoni oçiş
          </button>
        )}
        {video && <p className={`hr-watch ${watched ? 'ok' : ''}`}>{watched ? 'Video körildi' : 'Videoni oxirigaça köring: keyin test oçiladi.'}</p>}

        <h2 className="hr-guide-title">{lesson.title}</h2>
        {lesson.description && <div className="hr-guide-text">{lesson.description}</div>}

        {lesson.files.length > 0 && (
          <ul className="hr-files">
            {lesson.files.map((f) => (
              <li key={f.url}>
                <button onClick={() => { haptic.tap(); if (isImage(f.url)) setPhoto(f.url); else openExternal(absolute(f.url)); }}>
                  {isImage(f.url) ? <ImageIcon size={18} aria-hidden="true" /> : <FileText size={18} aria-hidden="true" />}
                  <span>{f.name}</span>
                  <em>{isImage(f.url) ? 'Rasm' : 'PDF'}</em>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="hr-sheet-foot">
        {lesson.quizCount > 0 ? (
          <button className="hr-go in compact" disabled={!watched} onClick={() => { haptic.light(); setQuiz(true); }}>
            {lesson.quizBest != null ? `Testni qayta işlaş (eng yaxşi ${lesson.quizBest} %)` : `Testni işlaş: ${lesson.quizCount} ta savol`}
          </button>
        ) : (
          <button className="hr-go in compact" disabled={!watched} onClick={() => { haptic.light(); onNext(); }}>Keyingi dars</button>
        )}
      </div>
      {photo && (
        <div className="hr-photo" role="dialog" aria-label="Rasm" onClick={() => setPhoto(null)}>
          <img src={assetUrl(photo)} alt="" />
          <button className="hr-ghost" aria-label="Yopiş"><X size={22} /></button>
        </div>
      )}
    </>
  );
}

/** YouTube videosi: oxiriga yaqin (90 %) yoki tugaganda "ko'rildi". API javob bermasa (ba'zi Telegram ko'rinishlari), 20 soniyadan keyin qo'lda tasdiqlash tugmasi chiqadi. */
function YoutubePlayer({ embed, title, onDone }: { embed: string; title: string; onDone: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [silent, setSilent] = useState(false);
  const heard = useRef(false);
  const src = `${embed}&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`;

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (!/(^|\.)youtube(-nocookie)?\.com$/.test(new URL(event.origin).hostname)) return;
      let data: { event?: string; info?: unknown } | null;
      try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (!data?.event) return;
      heard.current = true;
      setSilent(false);
      if (data.event === 'onStateChange' && data.info === 0) onDone();
      if (data.event === 'infoDelivery' && data.info && typeof data.info === 'object') {
        const info = data.info as { playerState?: number; currentTime?: number; duration?: number };
        if (info.playerState === 0) onDone();
        if (info.duration && info.currentTime && info.currentTime / info.duration >= 0.9) onDone();
      }
    };
    window.addEventListener('message', onMessage);
    const timer = window.setTimeout(() => { if (!heard.current) setSilent(true); }, 20000);
    return () => { window.removeEventListener('message', onMessage); window.clearTimeout(timer); };
  }, [onDone]);

  const listen = () => {
    let tries = 0;
    const ping = window.setInterval(() => {
      tries += 1;
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      if (heard.current || tries > 15) window.clearInterval(ping);
    }, 700);
  };

  return (
    <>
      <div className="hr-guide-video">
        <iframe ref={frame} src={src} title={title} onLoad={listen} allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen" />
      </div>
      {silent && <button className="hr-guide-link" onClick={() => { haptic.tap(); onDone(); }}><PlayCircle size={16} aria-hidden="true" />Videoni körib böldim</button>}
    </>
  );
}

function LessonQuiz({ token, lesson, onClose }: { token: string; lesson: HrCourseLesson; onClose: (finished: boolean) => void }) {
  const [result, setResult] = useState<HrQuizResult | null>(null);
  const [given, setGiven] = useState<number[]>([]);
  if (result) {
    return (
      <div className="hr-guide-body">
        <div className={`hr-score ${result.percent >= 70 ? 'ok' : 'bad'}`}><b>{result.percent} %</b><span>{result.correct} / {result.total} tö‘g‘ri</span></div>
        <ol className="hr-review">
          {lesson.quiz.map((q, i) => (
            <li key={i} className={result.right[i] ? 'ok' : 'bad'}>
              <b>{q.text}</b>
              {!result.right[i] && given[i] != null && <span>Sizniki: {q.options[given[i]] ?? '—'}</span>}
              <span>Tö‘g‘ri javob: {q.options[result.answers[i]]}</span>
            </li>
          ))}
        </ol>
        <div className="hr-quiz-actions">
          <button className="hr-go in compact" onClick={() => onClose(true)}>Darsga qaytiş</button>
        </div>
      </div>
    );
  }
  return (
    <QuizRun title={lesson.title} questions={lesson.quiz} onExit={() => onClose(false)}
      onSubmit={async (answers) => { setGiven(answers); setResult(await hrLessonQuiz(token, lesson.id, answers)); }} />
  );
}

function CourseExam({ token, exam, title, onClose }: { token: string; exam: HrCourseExam; title: string; onClose: () => void }) {
  const [run, setRun] = useState<HrCourseExamRun | null>(null);
  const [result, setResult] = useState<HrCourseExamResult | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(exam.status === 'started');
  useNativeBack(!run || !!result, onClose);

  const start = async () => {
    setError('');
    try { setRun(await hrCourseExamStart(token, exam.id)); } catch (e) { setError((e as Error).message); }
  };
  useEffect(() => { if (ready) void start(); }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps

  if (result) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label="Imtihon natijasi">
        <div className={`hr-score big ${result.passed ? 'ok' : 'bad'}`}>
          <b>{result.percent} %</b>
          <span>{result.correct} / {result.total} tö‘g‘ri · ötiş {result.passPercent} %</span>
          <p>{result.passed ? 'Tabriklaymiz, imtihondan ötdingiz.' : 'Afsuski, ötolmadingiz. Natija HR’ga yuborildi.'}</p>
        </div>
        <button className="hr-go in" onClick={onClose}>Kursga qaytiş</button>
      </div>
    );
  }
  if (!run) {
    return (
      <div className="hr-sheet done" role="dialog" aria-label="Yakuniy imtihon">
        <div className="hr-exam-intro">
          <h2>Yakuniy imtihon</h2>
          <p>{title}</p>
          <ul>
            <li>Faqat bir urinish: qayta topşirib bölmaydi.</li>
            <li>Boşlagandan keyin oxirigaça işlang, vaqt to‘xtamaydi.</li>
            <li>Ötolmasangiz yoki bugun topşirmasangiz oylikdan jarima ayriladi.</li>
          </ul>
          {error && <p className="hr-note" role="alert">{error}</p>}
        </div>
        <div className="hr-quiz-actions">
          <button className="hr-go in" onClick={() => { haptic.light(); setReady(true); void start(); }}>Imtihonni boşlaş</button>
          <button className="hr-quiz-ghost" onClick={onClose}>Keyinroq</button>
        </div>
      </div>
    );
  }
  return (
    <QuizRun title={run.title} questions={run.questions} exam deadline={run.durationMin ? new Date(run.startedAt).getTime() + run.durationMin * 60000 : null}
      onSubmit={async (answers) => setResult(await hrCourseExamSubmit(token, run.examId, answers))} />
  );
}

/** Savollar bittadan: variant tanlanadi, oxirida yuboriladi. Imtihonda chiqish tugmasi yo'q, vaqt tugasa o'zi yuboriladi. */
function QuizRun({ title, questions, onSubmit, onExit, exam, deadline }: {
  title: string; questions: HrQuizQuestion[]; onSubmit: (answers: number[]) => Promise<void>; onExit?: () => void; exam?: boolean; deadline?: number | null;
}) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const answersRef = useRef(answers);
  useEffect(() => { answersRef.current = answers; }, [answers]);
  const submitted = useRef(false);

  const submit = useCallback(async () => {
    if (submitted.current) return;
    submitted.current = true;
    setBusy(true); setError('');
    try { await onSubmit(answersRef.current); haptic.success(); }
    catch (e) { submitted.current = false; setError((e as Error).message); setBusy(false); }
  }, [onSubmit]);

  useEffect(() => {
    if (!deadline) return undefined;
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [deadline]);
  const left = deadline ? Math.max(0, Math.round((deadline - now) / 1000)) : null;
  useEffect(() => { if (left === 0) void submit(); }, [left, submit]);

  const q = questions[index];
  const last = index === questions.length - 1;
  const unanswered = answers.filter((a) => a < 0).length;
  return (
    <div className="hr-sheet light" role="dialog" aria-label={`${exam ? 'Imtihon' : 'Test'}: ${title}`}>
      <div className="hr-quiz-top">
        <span>{index + 1} / {questions.length}</span>
        {left != null ? <span className={left < 60 ? 'hr-timer low' : 'hr-timer'}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
          : onExit ? <button className="hr-quiz-ghost" onClick={onExit}>Chiqiş</button> : <span />}
        <div className="hr-quiz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index + 1}>
          <i style={{ width: `${((index + 1) / questions.length) * 100}%` }} />
        </div>
      </div>
      <div className="hr-quiz-body">
        <h2 className="hr-quiz-q">{q.text}</h2>
        <div className="hr-quiz-options" role="radiogroup" aria-label="Variantlar">
          {q.options.map((option, i) => (
            <button key={i} role="radio" aria-checked={answers[index] === i} className={`hr-quiz-opt${answers[index] === i ? ' on' : ''}`} disabled={busy}
              onClick={() => { haptic.tap(); setAnswers((c) => c.map((a, k) => (k === index ? i : a))); }}>
              <span>{String.fromCharCode(65 + i)}</span>{option}
            </button>
          ))}
        </div>
        {last && unanswered > 0 && <p className="hr-sub">{unanswered} ta savolga javob berilmagan.</p>}
        {error && <p className="hr-note" role="alert">{error}</p>}
      </div>
      <div className="hr-quiz-nav">
        <button className="hr-quiz-ghost" onClick={() => setIndex((i) => i - 1)} disabled={index === 0 || busy}>Orqaga</button>
        {last
          ? <button className="hr-quiz-next" onClick={() => void submit()} disabled={busy || answers[index] < 0}>{busy ? 'Yuborilmoqda…' : 'Topşiriş'}</button>
          : <button className="hr-quiz-next" onClick={() => setIndex((i) => i + 1)} disabled={answers[index] < 0}>Keyingisi</button>}
      </div>
    </div>
  );
}
