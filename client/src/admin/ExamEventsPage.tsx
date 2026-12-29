import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CalendarPlus, CheckCircle2, CircleAlert, ClipboardList, RefreshCw } from 'lucide-react';
import { createExamEvent, dateLabel, KIND_LABELS, listExamEvents, listExamGroups, listExamPapers, todayIso, type ExamEventSummary, type ExamGroupChoice, type ExamPaperChoice } from '../services/examEventsApi';
import { panelPath } from '../services/subdomains';
import { EventProgress } from './ExamEventParts';
import { PageHeader } from './ui';
import './examiner-panel.css';
import DayInput from '../components/DayInput';

/** Imtihon tayinlash: muallifning nashr qilingan varag'ini butun guruhga tayinlash va voqealar ro'yxati. */
export default function ExamEventsPage() {
  const navigate = useNavigate();
  const [papers, setPapers] = useState<ExamPaperChoice[]>([]);
  const [groups, setGroups] = useState<ExamGroupChoice[]>([]);
  const [events, setEvents] = useState<ExamEventSummary[] | null>(null);
  const [filialId, setFilialId] = useState('');
  const [groupId, setGroupId] = useState('');
  const [kind, setKind] = useState('');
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

  const filials = useMemo(() => {
    const seen = new Map<number, string>();
    for (const item of groups) if (!seen.has(item.filialId)) seen.set(item.filialId, item.filialName);
    return [...seen].map(([id, name]) => ({ id, name }));
  }, [groups]);
  // Filial bitta bo'lsa o'zi tanlanadi.
  useEffect(() => { if (!filialId && filials.length === 1) setFilialId(String(filials[0].id)); }, [filials, filialId]);
  const filialGroups = useMemo(() => groups.filter((item) => String(item.filialId) === filialId), [groups, filialId]);
  const group = useMemo(() => groups.find((item) => String(item.id) === groupId), [groups, groupId]);
  // Shu fan bo'yicha tayyor varaqlar soni: tasodifiy tanlash shulardan bo'ladi (qabul varaqlari guruhga berilmaydi).
  const ready = useMemo(() => (group
    ? papers.filter((item) => !item.unsupported && item.format !== 'entrance' && (!kind || item.kind === kind)
      && item.subject.trim().toLowerCase() === group.subject.trim().toLowerCase())
    : []), [papers, group, kind]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!group) return;
    setBusy(true);
    setError('');
    try {
      const created = await createExamEvent({ groupId: group.id, kind: kind || undefined, examDate: date, timeLimitMin: minutes ? Number(minutes) : undefined });
      navigate(panelPath(`/admin/exam/events/${created.id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Imtihonni tayinlab bölmadi.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="examiner-panel">
      <PageHeader icon={<ClipboardList size={24} />} title="Imtihon tayinlaş" description="Muallif naşr qilgan varaqni butun guruhga tayinlang. Öquvçilarni planşetga keyin birma-bir qöyasiz." />
      {error && <div className="examiner-message error" role="alert"><CircleAlert size={17} />{error}</div>}

      <section className="examiner-queue">
        <div className="examiner-section-heading"><div><h3>Yangi imtihon</h3><p>Filial va guruhni tanlang. Varaqni tizim özi tanlaydi: guruh fani bo‘yiça naşr qilinganlardan tasodifiy, guruhga qayta tuşmaydi.</p></div></div>
        <form className="exam-form" onSubmit={(event) => void submit(event)}>
          <label>Filial
            <select value={filialId} onChange={(event) => { setFilialId(event.target.value); setGroupId(''); }} required>
              <option value="">Filialni tanlang</option>
              {filials.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label>Guruh
            <select value={groupId} onChange={(event) => setGroupId(event.target.value)} required disabled={!filialId}>
              <option value="">{filialId ? 'Guruhni tanlang' : 'Avval filialni tanlang'}</option>
              {filialGroups.map((item) => <option key={item.id} value={item.id} disabled={item.members === 0}>{item.name} · {item.subject} · {item.members} kişi</option>)}
            </select>
          </label>
          <label>Imtihon turi
            <select value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="">Hammasi</option>
              {Object.entries(KIND_LABELS).filter(([key]) => key !== 'other').map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>Sana<DayInput value={date} onChange={(v) => setDate(v)} required /></label>
          <label>Vaqt (daqiqa)<input type="number" min={1} max={600} placeholder="varaq vaqti" value={minutes} onChange={(event) => setMinutes(event.target.value)} /></label>
          <button type="submit" className="exam-start-button" disabled={busy || !group || ready.length === 0}>{busy ? <RefreshCw size={16} className="is-spinning" /> : <CalendarPlus size={16} />} Tayinlaş</button>
        </form>
        {group && <p className="exam-hint">{ready.length === 0
          ? `“${group.subject}” fani bo‘yiça tayyor varaq yöq. Savol tuzuvçi varaq naşr qilişi kerak.`
          : `“${group.subject}” fani bo‘yiça ${ready.length} ta tayyor varaq bor. Biri tasodifiy tanlanadi.`}</p>}
        {papers.length === 0 && <p className="exam-hint">Naşr qilingan varaq yöq. Savol tuzuvçi varaqni naşr qilgaç şu yerda paydo böladi.</p>}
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
