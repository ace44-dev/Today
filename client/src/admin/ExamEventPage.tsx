import { displayPhone } from "../lib/phone";
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CircleAlert, ClipboardList, Copy, Lock, PenLine, Play, RefreshCw, UserX, X } from 'lucide-react';
import { copyText } from '../lib/copyText';
import { releaseTablet, useTablets } from '../qabul/tabletApi';
import { cancelSitting, closeExamEvent, dateLabel, getExamEvent, KIND_LABELS, markSittingAbsent, startSitting, type ExamEvent, type ExamSitting } from '../services/examEventsApi';
import { panelPath } from '../services/subdomains';
import { EventProgress, SittingChip } from './ExamEventParts';
import GradeSittingDialog from './GradeSittingDialog';
import { PageHeader } from './ui';
import './examiner-panel.css';

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' }) : '—');

/** Bitta guruh imtihoni: kimni planshetga qo'yish, kim topshirdi, ballar. */
export default function ExamEventPage() {
  const id = Number(useParams().id);
  const { tablets } = useTablets();
  const [event, setEvent] = useState<ExamEvent | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [grading, setGrading] = useState<ExamSitting | null>(null);

  const load = useCallback(async () => {
    try {
      setEvent(await getExamEvent(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Imtihonni yuklab bölmadi.');
    }
  }, [id]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  /** Amalni bajaradi; `action` xabar matnini qaytaradi (bo'sh bo'lsa xabar yo'q). */
  async function run(sitting: number, action: () => Promise<string>) {
    setBusyId(sitting);
    setError('');
    setNotice('');
    try {
      setNotice(await action());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Amalni bajarib bölmadi.');
    } finally {
      setBusyId(null);
      await load();
    }
  }

  const start = (sitting: ExamSitting) => run(sitting.id, async () => {
    const { tabletId } = await startSitting(sitting.id);
    return `${sitting.fullName} ${tabletId}-planshetda boshladi.`;
  });
  const cancel = (sitting: ExamSitting) => window.confirm(`${sitting.fullName} testini bekor qilasizmi? Belgilangan javoblar saqlanmaydi.`)
    ? run(sitting.id, async () => { await cancelSitting(sitting.id); return 'Test bekor qilindi, öquvçi navbatga qaytdi.'; }) : undefined;
  const absent = (sitting: ExamSitting) => run(sitting.id, async () => { await markSittingAbsent(sitting.id); return `${sitting.fullName} «kelmadi» deb belgilandi.`; });
  const close = () => window.confirm('Imtihonni yopasizmi? Boşlamaganlar «kelmadi» böladi.')
    ? run(0, async () => { await closeExamEvent(id); return 'Imtihon yopildi.'; }) : undefined;

  if (!event) {
    return <main className="examiner-panel">
      <Link className="exam-back" to={panelPath('/admin/exam/events')}><ArrowLeft size={15} /> Imtihonlar</Link>
      {error ? <div className="examiner-message error" role="alert"><CircleAlert size={17} />{error}</div> : <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Yuklanmoqda…</span></div>}
    </main>;
  }

  const counts = {
    total: event.sittings.length,
    waiting: event.sittings.filter((item) => item.status === 'waiting').length,
    inProgress: event.sittings.filter((item) => item.status === 'in_progress').length,
    submitted: event.sittings.filter((item) => item.status === 'submitted').length,
    absent: event.sittings.filter((item) => item.status === 'absent').length,
  };
  const freeTablets = tablets.filter((tablet) => tablet.kind === 'imtihon' && tablet.online && !tablet.assignment).length;
  const next = event.sittings.find((item) => item.status === 'waiting');
  const open = event.status === 'open';

  return (
    <main className="examiner-panel">
      <Link className="exam-back" to={panelPath('/admin/exam/events')}><ArrowLeft size={15} /> Imtihonlar</Link>
      <PageHeader
        icon={<ClipboardList size={24} />}
        title={`${event.title} · ${event.groupName}`}
        description={`${KIND_LABELS[event.kind] ?? event.kind} · ${event.subject} · ${dateLabel(event.examDate)} · ${event.timeLimitMin ? `${event.timeLimitMin} daqiqa` : 'vaqt çeklanmagan'} · jami ${event.maxScore} ball${open ? '' : ' · yopilgan'}`}
        actions={open ? <button className="examiner-refresh" type="button" onClick={() => void close()} disabled={busyId !== null}><Lock size={16} /> Yopiş</button> : undefined}
      />
      {(error || notice) && <div className={`examiner-message ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>{error ? <CircleAlert size={17} /> : <CheckCircle2 size={17} />}{error || notice}</div>}

      <section className="examiner-queue">
        <div className="examiner-section-heading">
          <div><h3>Öquvçilar</h3><p>{freeTablets ? `${freeTablets} ta planşet böş.` : 'Böş planşet yöq.'} Planşetga qöyilganda test özi oçiladi.</p></div>
          {open && next && <button type="button" className="exam-start-button" disabled={busyId !== null || freeTablets === 0} title={freeTablets === 0 ? 'Böş planşet yöq' : undefined} onClick={() => void start(next)}><Play size={16} fill="currentColor" /> Keyingisini qöyiş</button>}
        </div>
        <EventProgress event={counts} />
        <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Öquvçi</th><th>Kabinet kodi va paroli</th><th>Holat</th><th>Planşet</th><th>Boşladi</th><th>Natija</th><th /></tr></thead><tbody>
          {event.sittings.map((sitting) => <tr key={sitting.id}>
            <td><strong>{sitting.fullName}</strong>{sitting.phone && <small>{displayPhone(sitting.phone)}</small>}</td>
            <td>{sitting.loginCode ? <div className="exam-login"><code>{sitting.loginCode}</code><code>{sitting.loginPassword ?? '—'}</code>
              <button type="button" className="exam-login-copy" title="Kabinet kodi va parolini nusxalaş" aria-label={`${sitting.fullName} login va parolini nusxalaş`} onClick={() => void copyText(`${sitting.loginCode}  ${sitting.loginPassword ?? ''}`.trim())}><Copy size={13} /></button></div> : <small className="exam-warn" title="O'quvchining kabineti ochilmagan: menejer kabinet ochgach u imtihonga kira oladi.">Kabinet ochilmagan</small>}</td>
            <td><SittingChip status={sitting.status} />{sitting.needsGrading && <span className="exam-chip is-grading">Baholanmagan</span>}{sitting.ended === 'time' && <small>vaqt tugadi</small>}{sitting.ended === 'kicked' && <small className="exam-kicked">imtihondan çiqarildi</small>}{sitting.violations > 0 && sitting.ended !== 'kicked' && <small className="exam-kicked">{sitting.violations} ogohlantirish</small>}</td>
            <td>{(sitting.status === 'in_progress' || sitting.status === 'waiting') && sitting.tabletId ? `Planşet ${sitting.tabletId}${sitting.status === 'waiting' ? ' · kirdi' : ''}` : '—'}</td>
            <td>{clock(sitting.startedAt)}</td>
            <td>{sitting.score !== null && sitting.maxScore ? <div className="exam-score"><strong>{sitting.score} / {sitting.maxScore}</strong><small>{Math.round((sitting.score / sitting.maxScore) * 100)}%</small></div> : '—'}</td>
            <td><div className="exam-row-actions">
              {open && sitting.status === 'waiting' && sitting.tabletId && <button type="button" className="exam-cancel-button" disabled={busyId !== null} onClick={() => void run(sitting.id, async () => { await releaseTablet(sitting.tabletId!); return `${sitting.fullName} planşetdan çiqarildi.`; })}><X size={14} /> Planşetdan çiqariş</button>}
              {open && sitting.status === 'waiting' && !sitting.tabletId && <>
                <button type="button" className="exam-start-button is-small" disabled={busyId !== null || freeTablets === 0} title={freeTablets === 0 ? 'Böş planşet yöq' : undefined} onClick={() => void start(sitting)}><Play size={14} fill="currentColor" /> Planşetga qöyiş</button>
                <button type="button" className="exam-cancel-button" disabled={busyId !== null} onClick={() => void absent(sitting)}><UserX size={14} /> Kelmadi</button>
              </>}
              {sitting.status === 'submitted' && event.hasOpen && <button type="button" className="exam-start-button is-small" onClick={() => setGrading(sitting)}><PenLine size={14} /> {sitting.needsGrading ? 'Baholash' : 'Ballarni köriş'}</button>}
              {sitting.status === 'in_progress' && <button type="button" className="exam-cancel-button" disabled={busyId !== null} onClick={() => void cancel(sitting)}><X size={14} /> Bekor qiliş</button>}
            </div></td>
          </tr>)}
        </tbody></table></div>
      </section>
      {grading && <GradeSittingDialog sittingId={grading.id} studentName={grading.fullName} onClose={() => setGrading(null)} onSaved={(message) => { setNotice(`Ball saqlandi: ${message}`); void load(); }} />}
    </main>
  );
}
