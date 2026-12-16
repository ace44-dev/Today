import { displayPhone } from "../lib/phone";
import { useEffect, useState } from 'react';
import { Activity, Check, CheckCircle2, CircleAlert, Clock3, LoaderCircle, Play, RefreshCw, Tablet as TabletIcon, Users, X } from 'lucide-react';
import type { ExaminerQueueStudent } from '../services/api';
import { untestedSubjects, useExamDesk, type ExamOptions } from './useExamDesk';
import ExamOptionSelects from './ExamOptionSelects';
import './tp-examiner.css';
import MyKpiCard from '../results/MyKpiCard';

const PHASE = { test: 'Test', psych: 'Sörovnoma', done: 'Tugadi' } as const;
const initials = (name: string) => name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();
const clock = (iso: string) => new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' });
const minutesSince = (iso: string, now: number) => Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));

/** Imtihonchi stoli: raqamlar, planshetlar, navbat va natijalar (glass uslubida). */
export default function ExaminerDashboard() {
  const desk = useExamDesk();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30_000); return () => window.clearInterval(timer); }, []);

  const { waiting, tablets, completed, stuck, freeTablets, busyId } = desk;

  return <div className="tp-page tp-desk">
    <MyKpiCard />
    <header className="tp-head tp-head-row">
      <div><span className="tp-eyebrow">Today Ta’lim · Imtihon markazi</span><h1>Imtihon</h1><p>Öquvçini tanlab «Testni boşlaş» ni bosing. Test böş planşetda özi oçiladi.</p></div>
      <button type="button" className="tp-btn tp-glass-btn" onClick={() => void desk.refresh(true)} disabled={desk.refreshing}><RefreshCw size={15} className={desk.refreshing ? 'tp-spin' : ''} /> Yangilaş</button>
    </header>

    <section className="tp-xstats" aria-label="Imtihon holati">
      <article className="tp-glass tp-xstat"><span className="tp-xstat-icon"><Users size={20} /></span><div><small>Navbatda</small><b>{waiting.length}</b></div></article>
      <article className="tp-glass tp-xstat is-live"><span className="tp-xstat-icon"><Activity size={20} /></span><div><small>Jarayonda</small><b>{desk.inProgress}</b></div></article>
      <article className="tp-glass tp-xstat"><span className="tp-xstat-icon"><CheckCircle2 size={20} /></span><div><small>Bugun yakunlangan</small><b>{completed.length}</b></div></article>
    </section>

    {desk.error && <div className="tp-glass tp-xerror" role="alert"><CircleAlert size={17} /><span>{desk.error}</span><button type="button" className="tp-btn" onClick={() => { desk.setError(''); void desk.refresh(true); }}>Qayta uriniş</button></div>}
    {desk.notice && <p className="tp-glass tp-xnotice" role="status"><Check size={15} /> {desk.notice}<button type="button" aria-label="Yopiş" onClick={() => desk.setNotice('')}><X size={14} /></button></p>}

    <section aria-labelledby="tp-tablets-title" className="tp-xsection">
      <div className="tp-xsection-head"><h2 id="tp-tablets-title">Planşetlar</h2><span>{freeTablets ? `${freeTablets} ta böş` : 'Böş planşet yöq'} · sahifa: <code>/tablet/1</code> … <code>/tablet/5</code></span></div>
      <ul className="tp-xtiles">
        {tablets.map((tablet) => {
          const job = tablet.assignment;
          const state = job ? 'busy' : tablet.online ? 'free' : 'off';
          return <li key={tablet.id} className={`tp-glass tp-xtile is-${state}`}>
            <div className="tp-xtile-top"><span className="tp-xtile-icon"><TabletIcon size={18} /></span><b>Planşet {tablet.id}</b><span className={`tp-dot is-${state}`} aria-hidden="true" /></div>
            {job ? <>
              <div className="tp-xtile-body"><strong>{job.studentName}</strong><small>{job.subject} · {job.mode === 'paper' ? 'guruh imtihoni' : job.mode === 'cefr' ? `CEFR ${job.cefr}` : 'daraja testi'}</small></div>
              <div className="tp-xtile-foot"><span className="tp-chip is-live">{PHASE[job.phase]} · {minutesSince(job.startedAt, now)} daq</span>
                <button type="button" className="tp-icon-btn is-bordered" title="Testni bekor qiliş" aria-label={`${job.studentName} testini bekor qiliş`} disabled={busyId === job.studentId} onClick={() => void desk.cancel({ id: job.studentId, fullName: job.studentName })}><X size={15} /></button></div>
            </> : <div className="tp-xtile-body"><strong>{tablet.online ? 'Tayyor' : 'Öçiq'}</strong><small>{tablet.online ? 'Öquvçi kutmoqda' : <>Planşetda <code>/tablet/{tablet.id}</code> ni oçing</>}</small></div>}
          </li>;
        })}
        {tablets.length === 0 && <li className="tp-glass tp-xtile is-off"><div className="tp-xtile-body"><strong>Yuklanmoqda…</strong></div></li>}
      </ul>
    </section>

    <section className="tp-glass tp-xpanel" aria-labelledby="tp-queue-title">
      <div className="tp-xpanel-head"><div><h2 id="tp-queue-title">Bugungi test navbati</h2><p>Röyxatdan ötgan öquvçilar şu yerda paydo böladi.</p></div><span className="tp-xcount">{waiting.length} öquvçi</span></div>
      {desk.loading ? <div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div> : waiting.length === 0
        ? <div className="tp-empty tp-empty-sm"><Clock3 size={24} /><b>Navbat böş</b><span>Bugun yangi röyxatdan ötgan öquvçilar şu yerda körinadi.</span></div>
        : <ul className="tp-queue-list">{waiting.map((student, index) => <QueueRow key={student.id} student={student} first={index === 0} subject={desk.subjectFor(student)} skill={desk.isSkillExam(student, desk.subjectFor(student))} papers={desk.entrancePapersFor(desk.subjectFor(student))} paperId={desk.paperFor(student, desk.subjectFor(student))?.id ?? null} onPaper={(id) => desk.setPaperChoice((current) => ({ ...current, [student.id]: id }))} busy={busyId === student.id} canStart={freeTablets > 0} options={desk.optionsFor(student)} onOptions={(patch) => desk.setOptions(student.id, patch)} onSubject={(value) => desk.setSubject(student.id, value)} onStart={() => void desk.begin(student.id)} />)}</ul>}
    </section>

    {stuck.length > 0 && <section className="tp-glass tp-xpanel" aria-labelledby="tp-stuck-title">
      <div className="tp-xpanel-head"><div><h2 id="tp-stuck-title">Planşetsiz davom etayotgan testlar</h2><p>Serverda «jarayonda» turib qolgan testlarni bekor qiling.</p></div></div>
      <ul className="tp-queue-list">{stuck.map((student) => <li key={student.id} className="tp-qrow">
        <span className="tp-avatar" aria-hidden="true">{initials(student.fullName)}</span>
        <div className="tp-qinfo"><strong>{student.fullName}</strong><small>{student.testSubject ?? 'Fan belgilanmagan'}</small></div>
        <button type="button" className="tp-btn" disabled={busyId === student.id} onClick={() => void desk.cancel(student)}>Bekor qiliş</button>
      </li>)}</ul>
    </section>}

    {completed.length > 0 && <section className="tp-glass tp-xpanel" aria-labelledby="tp-done-title">
      <div className="tp-xpanel-head"><div><h2 id="tp-done-title">Bugungi natijalar</h2><p>Guruhga biriktirişni menejer bajaradi.</p></div><span className="tp-xcount">{completed.length} öquvçi</span></div>
      <ul className="tp-queue-list">{completed.map((student) => <li key={student.id} className="tp-qrow tp-done-row">
        <span className="tp-avatar" aria-hidden="true">{initials(student.fullName)}</span>
        <div className="tp-qinfo"><strong>{student.fullName}</strong><small>{student.grade}{student.psychSubmitted ? ' · sörovnoma topşirgan' : ''}</small></div>
        <div className="tp-rchips">
          {student.testResults.length ? student.testResults.map((result) => <span key={result.subject} className="tp-rchip" title={`${result.score} / ${result.total} töğri`}>{result.subject}<b>{result.reached_level}-daraja</b><i>{result.score}/{result.total}</i></span>) : <span className="tp-hint">Natija yöq</span>}
          {student.cefrOutcome && <span className={`tp-rchip ${student.cefrOutcome.confirmed ? 'is-ok' : 'is-bad'}`} title={student.cefrOutcome.skills.map((skill) => `${skill.skill} ${skill.correct}/${skill.total}`).join(', ')}>CEFR {student.cefrOutcome.claimed}<b>{student.cefrOutcome.confirmed ? 'tasdiqlandi' : 'tasdiqlanmadi'}</b></span>}
        </div>
      </li>)}</ul>
    </section>}
  </div>;
}

function QueueRow({ student, first, subject, skill, papers, paperId, onPaper, busy, canStart, options: examOptions, onOptions, onSubject, onStart }: { student: ExaminerQueueStudent; first: boolean; subject: string; skill: boolean; papers: { id: number; title: string }[]; paperId: number | null; onPaper: (id: number) => void; busy: boolean; canStart: boolean; options: ExamOptions; onOptions: (patch: Partial<ExamOptions>) => void; onSubject: (value: string) => void; onStart: () => void }) {
  const options = untestedSubjects(student).length ? untestedSubjects(student) : student.subjects;
  return <li className={`tp-qrow ${first ? 'is-first' : ''}`}>
    <span className="tp-avatar" aria-hidden="true">{initials(student.fullName)}</span>
    <div className="tp-qinfo"><strong>{student.fullName}</strong><small>{student.grade} · {displayPhone(student.phone)} · {clock(student.createdAt)} da keldi</small></div>
    {options.length > 1
      ? <select className="tp-select" value={subject} onChange={(event) => onSubject(event.target.value)} aria-label={`${student.fullName} uçun test fani`}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>
      : <span className="tp-chip is-next">{subject || 'Fan yöq'}</span>}
    {skill
      ? (papers.length === 0 ? <span className="tp-chip" title="Muallif qabul varağini yaratıb naşr qilişi kerak">Qabul varağı yöq</span>
        : papers.length === 1 ? <span className="tp-chip is-next">{papers[0].title}</span>
        : <select className="tp-select" value={paperId ?? ''} onChange={(event) => onPaper(Number(event.target.value))} aria-label={`${student.fullName} uçun qabul varağı`}>{papers.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>)
      : <ExamOptionSelects className="tp-select" value={examOptions} name={student.fullName} onChange={onOptions} />}
    <button type="button" className={`tp-btn ${first ? 'is-primary' : ''}`} onClick={onStart} disabled={busy || !subject || !canStart} title={canStart ? undefined : 'Böş planşet yöq'}>
      {busy ? <LoaderCircle size={15} className="tp-spin" /> : <Play size={15} />} Testni boşlaş
    </button>
  </li>;
}
