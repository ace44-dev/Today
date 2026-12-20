import { displayPhone } from "../lib/phone";
import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { Activity, ArrowUpRight, CheckCircle2, CircleAlert, Clock3, FileCheck2, Play, RefreshCw, Tablet as TabletIcon, Users, X, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { dateLabel, listExamEvents, todayIso, type ExamEventSummary } from '../services/examEventsApi';
import { moduleUrl, panelPath } from '../services/subdomains';
import { EventProgress } from './ExamEventParts';
import { untestedSubjects, useExamDesk } from '../examiner/useExamDesk';
import ExamOptionSelects from '../examiner/ExamOptionSelects';
import { ResultChips } from './studentUi';
import { PageHeader } from './ui';
import { createTabletPairCode, deleteTablet, renameTablet, setTabletCount, type TabletPairCode } from '../qabul/tabletApi';
import './examiner-panel.css';

type Desk = ReturnType<typeof useExamDesk>;

/** Guruh imtihonlari ro'yxati (bugungi yoki barchasi), 10 soniyada yangilanadi. */
function useExamEvents(date?: string) {
  const [events, setEvents] = useState<ExamEventSummary[] | null>(null);
  useEffect(() => {
    let active = true;
    const load = () => listExamEvents(date).then((list) => { if (active) setEvents(list); }).catch(() => undefined);
    void load();
    const timer = window.setInterval(load, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [date]);
  return events;
}

const jobLabel = (job: { mode: string; cefr: string | null }) => (job.mode === 'paper' ? 'guruh imtihoni' : job.mode === 'cefr' ? `CEFR ${job.cefr}` : 'daraja testi');

/** Sahifa sarlavhasi, yangilash tugmasi va xabarlar: imtihon bo'limlarining hammasida bir xil. */
function DeskPage({ desk, icon: Icon, title, description, children }: { desk: Desk; icon: LucideIcon; title: string; description: string; children: ReactNode }) {
  return (
    <main className="examiner-panel">
      <PageHeader
        icon={<Icon size={24} />}
        title={title}
        description={description}
        actions={<button className="examiner-refresh" type="button" onClick={() => void desk.refresh(true)} disabled={desk.refreshing}><RefreshCw size={16} className={desk.refreshing ? 'is-spinning' : ''} /> Yangilaş</button>}
      />
      {(desk.error || desk.notice) && <div className={`examiner-message ${desk.error ? 'error' : 'success'}`} role={desk.error ? 'alert' : 'status'}>{desk.error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{desk.error || desk.notice}</div>}
      {children}
    </main>
  );
}

/** Bugungi imtihonlar: navbat va serverda qolib ketgan testlar. */
export default function ExaminerPanel() {
  const desk = useExamDesk();
  const { waiting, stuck, completed, freeTablets, busyId } = desk;
  const today = useExamEvents(todayIso());

  return (
    <DeskPage desk={desk} icon={FileCheck2} title="Bugungi imtihonlar" description="Öquvçini tanlab «Testni boşlaş» ni bosing. Test böş planşetda özi oçiladi.">
      <section className="examiner-stats" aria-label="Imtihon holati">
        <article><span className="examiner-stat-icon"><Users size={19} /></span><div><small>Navbatda</small><strong>{waiting.length}</strong></div></article>
        <article><span className="examiner-stat-icon active"><Activity size={19} /></span><div><small>Jarayonda</small><strong>{desk.inProgress}</strong></div></article>
        <article><span className="examiner-stat-icon done"><CheckCircle2 size={19} /></span><div><small>Bugun yakunlangan</small><strong>{completed.length}</strong></div></article>
      </section>

      {today && today.length > 0 && <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Bugungi guruh imtihonlari</h3><p>Oraliq va yakuniy imtihonlar. Öquvçilarni planşetga imtihon sahifasidan qöyasiz.</p></div><Link className="exam-link" to={panelPath('/admin/exam/events')}>Hammasi</Link></div>
        <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Imtihon</th><th>Guruh</th><th>Jarayon</th><th /></tr></thead><tbody>
          {today.map((item) => <tr key={item.id}><td><strong>{item.title}</strong><small>{item.subject}{item.status === 'closed' ? ' · yopilgan' : ''}</small></td><td>{item.groupName}</td><td><EventProgress event={item} /></td><td><Link className="exam-link" to={panelPath(`/admin/exam/events/${item.id}`)}>Oçiş</Link></td></tr>)}
        </tbody></table></div>
      </section>}

      {stuck.length > 0 && <section className="examiner-active-list">
        <div className="examiner-section-heading"><div><h3>Planşetsiz davom etayotgan testlar</h3><p>Serverda «jarayonda» turib qolgan testlarni bekor qilib, öquvçini navbatga qaytaring.</p></div></div>
        <div className="active-exam-list">{stuck.map((student) => <article key={student.id}><span className="active-exam-icon"><FileCheck2 size={18} /></span><div><strong>{student.fullName}</strong><small>{student.testSubject}</small></div><div className="exam-row-actions"><button type="button" className="exam-cancel-button" onClick={() => void desk.cancel(student)} disabled={busyId === student.id}><X size={14} /> Bekor qiliş</button></div></article>)}</div>
      </section>}

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Test navbati</h3><p>{freeTablets ? `${freeTablets} ta planşet böş.` : 'Böş planşet yöq.'} Röyxatdan ötgan öquvçilar şu yerda paydo böladi.</p></div><span className="queue-count">{waiting.length} öquvçi</span></div>
        {desk.loading ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Navbat yuklanmoqda…</span></div> : waiting.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Navbat böş</strong><span>Bugun yangi röyxatdan ötgan öquvçilar şu yerda körinadi.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Öquvçi</th><th>Sinf</th><th>Test fani</th><th>Vaqt va şart</th><th>Röyxatdan ötdi</th><th /></tr></thead><tbody>
            {waiting.map((student) => {
              const options = untestedSubjects(student).length ? untestedSubjects(student) : student.subjects;
              const subject = desk.subjectFor(student);
              const skills = desk.isSkillExam(student, subject);
              const papers = skills ? desk.entrancePapersFor(subject) : [];
              const paper = skills ? desk.paperFor(student, subject) : null;
              return <tr key={student.id}>
                <td><strong>{student.fullName}</strong><small>{displayPhone(student.phone)}</small>{student.examKind === 'skills' && <small title="CEFR/IELTS kursi: listening, reading va writing qabul varağidan topşiradi.">CEFR/IELTS · skill testi</small>}</td>
                <td>{student.grade || '—'}</td>
                <td>{options.length === 0 ? <small className="exam-warn" title="Anketada kurs va fan tanlanmagan. Menejer anketani to'ldirgach test boshlanadi.">Anketada fan yöq</small> : <select value={subject} onChange={(event) => desk.setSubject(student.id, event.target.value)} aria-label={`${student.fullName} uçun test fani`}>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>}{skills && <small>CEFR {student.claimedCefr} · skill testi</small>}</td>
                <td>{skills ? (papers.length === 0 ? <small className="exam-warn" title="Muallif qabul varağini yaratıb naşr qilişi kerak">Qabul varağı yöq</small>
                  : papers.length === 1 ? <small>{papers[0].title}</small>
                  : <select value={paper?.id ?? ''} onChange={(event) => desk.setPaperChoice((current) => ({ ...current, [student.id]: Number(event.target.value) }))} aria-label={`${student.fullName} uçun qabul varağı`}>{papers.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>) : <ExamOptionSelects value={desk.optionsFor(student)} name={student.fullName} onChange={(patch) => desk.setOptions(student.id, patch)} />}</td>
                <td>{new Date(student.createdAt).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}</td>
                <td><button type="button" className="exam-start-button" onClick={() => void desk.begin(student.id)} disabled={busyId === student.id || !subject || freeTablets === 0} title={!subject ? 'Anketada fan yöq: menejer kurs/fan qöşişi kerak' : freeTablets === 0 ? 'Böş planşet yöq' : undefined}>{busyId === student.id ? <RefreshCw size={16} className="is-spinning" /> : <Play size={16} fill="currentColor" />} Testni boşlaş <ArrowUpRight size={15} /></button></td>
              </tr>;
            })}
          </tbody></table></div>
        )}
      </section>
    </DeskPage>
  );
}

/** Planshetlar: ro'yxat (qo'shish, nomini o'zgartirish, o'chirish), qaysi biri bo'sh, kimda qanday imtihon ketyapti. */
export function ExamTabletsPage() {
  const desk = useExamDesk();
  const { tablets, students } = desk;
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [pair, setPair] = useState<TabletPairCode | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!pair) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [pair]);
  const pairLeft = pair ? Math.max(0, Math.floor((new Date(pair.expiresAt).getTime() - now) / 1000)) : 0;

  async function makePairCode() {
    setBusy(true);
    desk.setError('');
    try {
      setPair(await createTabletPairCode());
      setNow(Date.now());
    } catch (cause) {
      desk.setError(cause instanceof Error ? cause.message : 'Kod yaratib bölmadi.');
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<unknown>, done?: () => void) {
    setBusy(true);
    desk.setError('');
    try {
      await action();
      done?.();
      await desk.refreshTablets();
    } catch (cause) {
      desk.setError(cause instanceof Error ? cause.message : 'Amal bajarilmadi.');
    } finally {
      setBusy(false);
    }
  }

  const groups: { kind: 'qabul' | 'imtihon'; title: string; hint: string }[] = [
    { kind: 'qabul', title: 'Qabul planşetlari', hint: 'Abituriyent testi uçun. Har filialda alohida.' },
    { kind: 'imtihon', title: 'Imtihon planşetlari', hint: 'Guruh imtihonlari uçun (faqat imtihon öтadigan filialda).' },
  ];

  return (
    <DeskPage desk={desk} icon={TabletIcon} title="Planşetlar" description={`${tablets[0]?.filialName ? `${tablets[0].filialName} filiali. ` : ''}Planşetlar sonini belgilang va qaysi biri böş ekanini körıng. Har planşetda bir vaqtda bitta test ketadi.`}>
      <section className="examiner-active-list">
        <div className="exam-count-rows">
          {([{ kind: 'qabul', label: 'Qabul planşetlari', max: 15 }, { kind: 'imtihon', label: 'Imtihon planşetlari', max: 30 }] as const).map((item) => {
            const count = tablets.filter((tablet) => tablet.kind === item.kind).length;
            const change = (next: number) => void run(() => setTabletCount(item.kind, next));
            return <div key={item.kind} className="exam-count-row">
              <span>{item.label}</span>
              <div className="exam-count-stepper" role="group" aria-label={`${item.label} soni`}>
                <button type="button" onClick={() => change(count - 1)} disabled={busy || count <= 0} aria-label="Kamaytirish">−</button>
                <strong aria-live="polite">{count}</strong>
                <button type="button" onClick={() => change(count + 1)} disabled={busy || count >= item.max} aria-label="Köpaytirish">+</button>
              </div>
              <small>{item.max} tagaça</small>
            </div>;
          })}
        </div>
      </section>
      <section className="examiner-active-list">
        <div className="examiner-section-heading"><div><h3>Yangi qurilmani ulaş</h3><p>Planşetda kirişda parol yozmaslik uçun: kod yarating, planşetda «Planşetni kod bilan ulaş» ni bosib kodni kiriting. Kod bir marta ishlaydi.</p></div></div>
        <div className="exam-pair-box">
          <button type="button" className="exam-start-button" onClick={() => void makePairCode()} disabled={busy}>{pair && pairLeft > 0 ? 'Yangi kod' : 'Ulaş kodini yaratiş'}</button>
          {pair && (pairLeft > 0
            ? <div className="exam-pair-code" aria-live="polite"><strong>{pair.code}</strong><span>{Math.floor(pairLeft / 60)}:{String(pairLeft % 60).padStart(2, '0')} ichida kiriting</span></div>
            : <div className="exam-pair-code is-expired"><span>Kodning muddati tugadi. Yangi kod yarating.</span></div>)}
        </div>
      </section>
      {groups.map((group) => {
        const list = tablets.filter((tablet) => tablet.kind === group.kind);
        const free = list.filter((tablet) => tablet.online && !tablet.assignment).length;
        if (group.kind === 'imtihon' && list.length === 0) return null;
        return (
          <section key={group.kind} className="examiner-active-list">
            <div className="examiner-section-heading"><div><h3>{group.title}</h3><p>{group.hint} {list.length ? (free ? `${free} ta böş.` : 'Böş planşet yöq.') : 'Hali qöşilmagan.'}</p></div></div>
            <div className="active-exam-list">
              {list.map((tablet) => {
                const job = tablet.assignment;
                const student = job ? students.find((entry) => entry.id === job.studentId) : undefined;
                return <article key={tablet.id}>
                  <span className="active-exam-icon"><TabletIcon size={18} /></span>
                  <div>
                    {editing === tablet.id ? (
                      <form className="exam-tablet-add is-inline" onSubmit={(event) => { event.preventDefault(); void run(() => renameTablet(tablet.id, draft), () => setEditing(null)); }}>
                        <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={60} aria-label="Yangi nom" autoFocus required />
                        <button type="submit" className="exam-start-button is-small" disabled={busy || !draft.trim()}>Saqlaş</button>
                        <button type="button" className="exam-cancel-button" onClick={() => setEditing(null)}>Bekor</button>
                      </form>
                    ) : <>
                      <strong>{tablet.name} · {job ? job.studentName : tablet.online ? 'kutmoqda' : 'öçiq'}</strong>
                      <small>{job ? `${job.subject} · ${jobLabel(job)} · ${job.phase === 'test' ? 'test' : job.phase === 'psych' ? 'sörovnoma' : 'tugadi'}` : tablet.online ? 'Böş' : `Planşet sahifasi oçilmagan: ${moduleUrl('qabul', `/tablet/${tablet.id}`)}`}</small>
                    </>}
                  </div>
                  {job && <div className="exam-row-actions"><button type="button" className="exam-cancel-button" onClick={() => void desk.cancel(student ?? { id: job.studentId, fullName: job.studentName } as never)}>Böşatiş</button></div>}
                  {!job && editing !== tablet.id && <div className="exam-row-actions">
                    <button type="button" className="exam-cancel-button" disabled={busy} onClick={() => { setEditing(tablet.id); setDraft(tablet.name); }}>Nomi</button>
                    <button type="button" className="exam-cancel-button" disabled={busy || tablet.online} title={tablet.online ? 'Planşet yoniq: avval sahifasini yoping' : undefined} onClick={() => { if (window.confirm(`“${tablet.name}” ro‘yxatdan öçirilsinmi?`)) void run(() => deleteTablet(tablet.id)); }}>Öçiriş</button>
                  </div>}
                </article>;
              })}
            </div>
          </section>
        );
      })}
    </DeskPage>
  );
}

/** Natijalar: bugun test topshirganlar va ularning darajalari. */
export function ExamResultsPage() {
  const desk = useExamDesk();
  const { completed } = desk;
  const events = useExamEvents();

  return (
    <DeskPage desk={desk} icon={CheckCircle2} title="Natijalar" description="Qabul testi va guruh imtihonlari natijalari. Guruhga biriktirişni menejer «Qabul» bölimida bajaradi.">
      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Guruh imtihonlari</h3><p>Topşirganlar soni va örtaça natija.</p></div><span className="queue-count">{events?.length ?? 0} ta</span></div>
        {events === null ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Yuklanmoqda…</span></div> : events.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Guruh imtihoni yöq</strong><span>«Imtihon tayinlaş» bölimida birinçisini tayinlang.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Imtihon</th><th>Guruh</th><th>Sana</th><th>Topşirdi</th><th>Örtaça</th><th /></tr></thead><tbody>
            {events.map((item) => <tr key={item.id}><td><strong>{item.title}</strong><small>{item.subject}{item.status === 'closed' ? ' · yopilgan' : ''}</small></td><td>{item.groupName}</td><td>{dateLabel(item.examDate)}</td><td>{item.submitted} / {item.total}</td><td>{item.avgPercent === null ? '—' : `${item.avgPercent}%`}</td><td><Link className="exam-link" to={panelPath(`/admin/exam/events/${item.id}`)}>Natijalar</Link></td></tr>)}
          </tbody></table></div>
        )}
      </section>

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Bugungi natijalar</h3><p>Erişilgan daraja va töğri javoblar soni.</p></div><span className="queue-count">{completed.length} öquvçi</span></div>
        {desk.loading ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Natijalar yuklanmoqda…</span></div> : completed.length === 0 ? (
          <div className="examiner-empty"><Clock3 size={23} /><strong>Hali natija yöq</strong><span>Bugun test topşirgan öquvçilar şu yerda körinadi.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Öquvçi</th><th>Sinf</th><th>Natijalar</th></tr></thead><tbody>
            {completed.map((student) => <tr key={student.id}><td><strong>{student.fullName}</strong><small>{displayPhone(student.phone)}</small></td><td>{student.grade}</td><td><ResultChips results={student.testResults} />{student.psychSubmitted && <small>Sörovnoma topşirgan</small>}{student.cefrOutcome && <small>CEFR {student.cefrOutcome.claimed}: {student.cefrOutcome.confirmed ? 'tasdiqlandi' : 'tasdiqlanmadi'} ({student.cefrOutcome.skills.map((skill) => `${skill.skill} ${skill.correct}/${skill.total}`).join(', ')})</small>}</td></tr>)}
          </tbody></table></div>
        )}
      </section>
    </DeskPage>
  );
}
