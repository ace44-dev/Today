import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, CircleAlert, ClipboardList, RefreshCw } from 'lucide-react';
import { createExamEvent, dateLabel, KIND_LABELS, listExamEvents, listExamGroups, listExamPapers, todayIso, type ExamEventSummary, type ExamGroupChoice, type ExamPaperChoice } from '../services/examEventsApi';
import { panelPath } from '../services/subdomains';
import { EventProgress } from './ExamEventParts';
import { PageHeader } from './ui';
import './examiner-panel.css';

/** Imtihon tayinlash: muallifning nashr qilingan varag'ini butun guruhga tayinlash va voqealar ro'yxati. */
export default function ExamEventsPage() {
  const navigate = useNavigate();
  const [papers, setPapers] = useState<ExamPaperChoice[]>([]);
  const [groups, setGroups] = useState<ExamGroupChoice[]>([]);
  const [events, setEvents] = useState<ExamEventSummary[] | null>(null);
  const [groupId, setGroupId] = useState('');
  const [paperId, setPaperId] = useState('');
  const [date, setDate] = useState(todayIso);
  const [minutes, setMinutes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await listExamEvents());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Imtihonlarni yuklab bölmadi.');
    }
  }, []);

  useEffect(() => {
    void Promise.all([listExamPapers(), listExamGroups()]).then(([paperList, groupList]) => { setPapers(paperList); setGroups(groupList); })
      .catch((cause) => setError(cause instanceof Error ? cause.message : 'Ma‘lumotlarni yuklab bölmadi.'));
    void loadEvents();
    const timer = window.setInterval(() => void loadEvents(), 10_000);
    return () => window.clearInterval(timer);
  }, [loadEvents]);

  const paper = useMemo(() => papers.find((item) => String(item.id) === paperId), [papers, paperId]);
  const group = useMemo(() => groups.find((item) => String(item.id) === groupId), [groups, groupId]);
  const usable = papers.filter((item) => !item.unsupported);

  async function submit(event: FormEvent, force = false) {
    event.preventDefault();
    if (!paper || !group) return;
    setBusy(true);
    setError('');
    try {
      const created = await createExamEvent({ paperId: paper.id, groupId: group.id, examDate: date, timeLimitMin: minutes ? Number(minutes) : undefined, force });
      navigate(panelPath(`/admin/exam/events/${created.id}`));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Imtihonni tayinlab bölmadi.';
      if (!force && message.includes('mos emas') && window.confirm(`${message}`)) {
        await submit(event, true);
        return;
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="examiner-panel">
      <PageHeader icon={<ClipboardList size={24} />} title="Imtihon tayinlaş" description="Muallif naşr qilgan varaqni butun guruhga tayinlang. Öquvçilarni planşetga keyin birma-bir qöyasiz." />
      {error && <div className="examiner-message error" role="alert"><CircleAlert size={17} />{error}</div>}

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Yangi imtihon</h3><p>Faqat variantli va qisqa javobli savollar bor varaqlar tanlanadi.</p></div></div>
        <form className="exam-form" onSubmit={(event) => void submit(event)}>
          <label>Guruh
            <select value={groupId} onChange={(event) => setGroupId(event.target.value)} required>
              <option value="">Guruhni tanlang</option>
              {groups.map((item) => <option key={item.id} value={item.id} disabled={item.members === 0}>{item.name} · {item.subject} · {item.members} kişi</option>)}
            </select>
          </label>
          <label>Imtihon varaği
            <select value={paperId} onChange={(event) => { setPaperId(event.target.value); setMinutes(''); }} required>
              <option value="">Varaqni tanlang</option>
              {papers.map((item) => <option key={item.id} value={item.id} disabled={Boolean(item.unsupported)}>{KIND_LABELS[item.kind] ?? item.kind} · {item.title} · {item.subject}{item.unsupported ? ' (hozirça mumkin emas)' : ''}</option>)}
            </select>
          </label>
          <label>Sana<input type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></label>
          <label>Vaqt (daqiqa)<input type="number" min={1} max={600} placeholder={paper?.durationMin ? String(paper.durationMin) : 'cheksiz'} value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label>
          <button type="submit" className="exam-start-button" disabled={busy || !paper || !group}>{busy ? <RefreshCw size={16} className="is-spinning" /> : <CalendarPlus size={16} />} Tayinlaş</button>
        </form>
        {papers.length > 0 && usable.length === 0 && <p className="exam-hint">Naşr qilingan varaqlarning hammasida hozirça qöllab-quvvatlanmaydigan bölim bor.</p>}
        {papers.length === 0 && <p className="exam-hint">Naşr qilingan varaq yöq. Savol tuzuvçi varaqni naşr qilgaç şu yerda paydo böladi.</p>}
        {paper?.unsupported && <p className="exam-hint">{paper.unsupported}</p>}
      </section>

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Tayinlangan imtihonlar</h3><p>Oxirgi 100 ta, yangisi tepada.</p></div><span className="queue-count">{events?.length ?? 0} ta</span></div>
        {events === null ? <div className="examiner-empty"><RefreshCw className="is-spinning" size={21} /><span>Yuklanmoqda…</span></div> : events.length === 0 ? (
          <div className="examiner-empty"><CheckCircle2 size={23} /><strong>Hali imtihon tayinlanmagan</strong><span>Yuqoridagi şakldan birinçisini tayinlang.</span></div>
        ) : (
          <div className="examiner-table-wrap"><table className="examiner-table"><thead><tr><th>Imtihon</th><th>Guruh</th><th>Sana</th><th>Jarayon</th><th /></tr></thead><tbody>
            {events.map((item) => <tr key={item.id}>
              <td><strong>{item.title}</strong><small>{KIND_LABELS[item.kind] ?? item.kind} · {item.subject}{item.status === 'closed' ? ' · yopilgan' : ''}</small></td>
              <td>{item.groupName}</td>
              <td>{dateLabel(item.examDate)}</td>
              <td><EventProgress event={item} />{item.ungraded > 0 && <span className="exam-chip is-grading">{item.ungraded} ta yozma/og‘zaki ish baholanmagan</span>}</td>
              <td><Link className="exam-link" to={panelPath(`/admin/exam/events/${item.id}`)}>Oçiş</Link></td>
            </tr>)}
          </tbody></table></div>
        )}
      </section>
    </main>
  );
}
