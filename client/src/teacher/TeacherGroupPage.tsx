import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, LoaderCircle, Paperclip, Save, Sparkles } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import FileUpload from '../admin/FileUpload';
import { assetUrl } from '../services/siteApi';
import { attachHomeworkPdf } from '../services/homeworkPdf';
import { getGroupPlan, setLessonUnit, type GroupPlan } from '../services/coursePlansApi';
import { getTeacherDashboard, getTeacherGroup, getTeacherJournal, getTeacherJournalRange, saveTeacherJournal, type JournalLessonSummary, type TeacherGroup } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import { LAST_GROUP_KEY } from './lastGroup';
import AttendanceNote from './AttendanceNote';
import { lockOf, useNow } from './attendanceWindow';
import './tp.css';

type GroupData = Awaited<ReturnType<typeof getTeacherGroup>>;
type Entry = JournalLessonSummary['entries'][number];
type Attendance = Entry['attendance'];
type Period = 'week' | 'month';
type Cell = { lessonId: number; studentId: number };
type LessonDetail = { lessonId: number; material: string; materialName: string; submissions: Record<number, { answer: string | null; fileUrl: string | null }> };

const WEEKDAYS = ['Ya', 'Du', 'Se', 'Ço', 'Pay', 'Ju', 'Şa'];
const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const MONTHS_GEN = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

const pad = (value: number) => String(value).padStart(2, '0');
const isoOf = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const dateOf = (iso: string) => new Date(`${iso}T12:00:00`);
const blankEntry = (studentId: number, fullName: string): Entry => ({ studentId, fullName, lessonGrade: null, homeworkGrade: null, conductGrade: null, attendance: 'present', note: '' });

function periodRange(anchor: string, period: Period) {
  const start = dateOf(anchor);
  const end = dateOf(anchor);
  if (period === 'week') {
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    end.setTime(start.getTime()); end.setDate(end.getDate() + 6);
  } else {
    start.setDate(1);
    end.setMonth(end.getMonth() + 1, 0);
  }
  return { from: isoOf(start), to: isoOf(end), start, end };
}

export default function TeacherGroupPage() {
  const { groupId: rawGroupId } = useParams();
  const groupId = Number(rawGroupId);
  const today = isoOf(new Date());
  const navigate = useNavigate();
  const [groups, setGroups] = useState<TeacherGroup[]>([]);

  const [data, setData] = useState<GroupData | null>(null);
  const [lessons, setLessons] = useState<JournalLessonSummary[]>([]);
  const [dirty, setDirty] = useState<number[]>([]);
  const [period, setPeriod] = useState<Period>('month');
  const [anchor, setAnchor] = useState(today);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [active, setActive] = useState<Cell | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [detail, setDetail] = useState<LessonDetail | null>(null);
  const [materialEdits, setMaterialEdits] = useState<Record<number, string>>({});
  const [materialNames, setMaterialNames] = useState<Record<number, string>>({});
  const [pdfBusy, setPdfBusy] = useState(false);
  const [plan, setPlan] = useState<GroupPlan | null>(null);
  const [unitBusy, setUnitBusy] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const now = useNow();

  const range = useMemo(() => periodRange(anchor, period), [anchor, period]);
  const students = useMemo(() => data?.students ?? [], [data]);

  const load = useCallback(async () => {
    if (!Number.isInteger(groupId) || groupId < 1) { setError('Guruh raqami notöğri.'); setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const [group, journal] = await Promise.all([getTeacherGroup(groupId), getTeacherJournalRange(groupId, range.from, range.to)]);
      const sorted = [...journal.lessons].sort((a, b) => a.lessonDate.localeCompare(b.lessonDate));
      setData(group);
      setLessons(sorted.map((lesson) => {
        const byStudent = new Map(lesson.entries.map((entry) => [entry.studentId, entry]));
        return { ...lesson, entries: group.students.map((student) => byStudent.get(student.id) ?? blankEntry(student.id, student.fullName)) };
      }));
      setDirty([]); setActive(null); setMaterialEdits({}); setMaterialNames({}); setDetail(null);
      setSelectedId((current) => (sorted.some((lesson) => lesson.id === current) ? current
        : (sorted.find((lesson) => lesson.lessonDate === today) ?? [...sorted].reverse().find((lesson) => lesson.lessonDate <= today) ?? sorted[0])?.id ?? null));
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni yuklab bölmadi.'); }
    finally { setLoading(false); }
  }, [groupId, range.from, range.to, today]);

  useEffect(() => { void load(); }, [load]);
  const reloadPlan = useCallback(() => {
    if (!Number.isInteger(groupId) || groupId < 1) return;
    getGroupPlan(groupId).then(setPlan).catch(() => setPlan(null));
  }, [groupId]);
  useEffect(() => { reloadPlan(); }, [reloadPlan]);

  async function pickUnit(lessonId: number, value: string) {
    setUnitBusy(true); setError(''); setNotice('');
    try {
      const result = await setLessonUnit(lessonId, value ? Number(value) : null);
      setLessons((current) => current.map((lesson) => (lesson.id === lessonId ? { ...lesson, unitId: result.unitId, topic: result.topic } : lesson)));
      reloadPlan();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Mavzuni biriktirib bölmadi.'); }
    finally { setUnitBusy(false); }
  }

  const selectedLesson = lessons.find((lesson) => lesson.id === selectedId) ?? null;
  const selectedDate = selectedLesson?.lessonDate ?? null;
  useEffect(() => {
    if (!selectedLesson || !selectedDate || selectedDate > today) return undefined;
    let alive = true;
    getTeacherJournal(groupId, selectedDate).then((journal) => {
      if (!alive) return;
      const submissions: LessonDetail['submissions'] = {};
      journal.students.forEach((student) => { if (student.submissionAnswer || student.submissionFileUrl) submissions[student.studentId] = { answer: student.submissionAnswer ?? null, fileUrl: student.submissionFileUrl ?? null }; });
      setDetail({ lessonId: selectedLesson.id, material: journal.lesson?.materialUrl ?? '', materialName: journal.lesson?.materialName ?? '', submissions });
    }).catch(() => undefined);
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, selectedLesson?.id, selectedDate, today]);

  useEffect(() => {
    if (Number.isInteger(groupId) && groupId > 0) localStorage.setItem(LAST_GROUP_KEY, String(groupId));
    getTeacherDashboard().then((result) => setGroups(result.groups)).catch(() => undefined);
  }, [groupId]);

  useEffect(() => {
    if (!active) return undefined;
    function close(event: MouseEvent) { if (!(event.target as HTMLElement).closest('.tp-jr-pop, .tp-jr-cell')) setActive(null); }
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [active]);

  function markDirty(lessonId: number) { setNotice(''); setDirty((current) => (current.includes(lessonId) ? current : [...current, lessonId])); }

  /** Davomat muddati o'tgan dars butunlay yopiq (menejer oladi), menejer olgan darsda faqat davomat belgilari o'zgarmaydi. */
  const lockFor = (lessonId: number) => lockOf(lessons.find((lesson) => lesson.id === lessonId)?.attendance, now);

  function patchEntry(cell: Cell, change: Partial<Entry>) {
    const lock = lockFor(cell.lessonId);
    if (lock === 'all') return;
    const patch = { ...change };
    if (lock === 'attendance') delete patch.attendance;
    if (!Object.keys(patch).length) return;
    setLessons((current) => current.map((lesson) => (lesson.id !== cell.lessonId ? lesson : {
      ...lesson,
      entries: lesson.entries.map((entry) => (entry.studentId === cell.studentId ? { ...entry, ...patch } : entry)),
    })));
    markDirty(cell.lessonId);
  }
  function setGrade(cell: Cell, grade: number | null) {
    const lesson = lessons.find((item) => item.id === cell.lessonId);
    const entry = lesson?.entries.find((item) => item.studentId === cell.studentId);
    patchEntry(cell, { homeworkGrade: grade, ...(grade != null && entry?.attendance === 'absent' ? { attendance: 'present' as Attendance } : {}) });
  }
  function setAttendance(cell: Cell, attendance: Attendance) { patchEntry(cell, { attendance }); }
  function setHomework(lessonId: number, homework: string) {
    if (lockFor(lessonId) === 'all') return;
    setLessons((current) => current.map((lesson) => (lesson.id === lessonId ? { ...lesson, homework } : lesson)));
    markDirty(lessonId);
  }
  function setMaterial(lessonId: number, url: string, name?: string) {
    if (lockFor(lessonId) === 'all') return;
    setMaterialEdits((current) => ({ ...current, [lessonId]: url }));
    setMaterialNames((current) => ({ ...current, [lessonId]: url ? (name ?? '') : '' }));
    markDirty(lessonId);
  }

  /** Vazifa PDF i: dars materiali sifatida biriktiriladi va AI undan vazifa matnini tayyorlaydi. */
  async function onHomeworkPdf(file: File | undefined, lesson: { id: number; topic: string; homework: string }) {
    if (!file) return;
    setPdfBusy(true); setError(''); setNotice('');
    try {
      const result = await attachHomeworkPdf(file, lesson.topic);
      setMaterial(lesson.id, result.url, result.name);
      if (result.homework) {
        if (!lesson.homework.trim() || window.confirm('Mavjud vazifa matni AI tayyorlagan matn bilan almaştirilsinmi?')) setHomework(lesson.id, result.homework);
        setNotice('PDF biriktirildi va vazifa matni tayyorlandi. Matnni tekşirib, «Saqlaş» ni bosing.');
      } else {
        setNotice('PDF biriktirildi.');
        setError(result.aiError || 'AI vazifa matnini tayyorlay olmadi.');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'PDF ni yuklab bölmadi.'); }
    finally { setPdfBusy(false); }
  }
  function allPresent(lessonId: number) {
    if (lockFor(lessonId) !== null) return;
    setLessons((current) => current.map((lesson) => (lesson.id === lessonId ? { ...lesson, entries: lesson.entries.map((entry) => ({ ...entry, attendance: 'present' as Attendance })) } : lesson)));
    markDirty(lessonId);
  }

  async function save() {
    setSaving(true); setError(''); setNotice('');
    try {
      for (const lessonId of dirty) {
        const lesson = lessons.find((item) => item.id === lessonId);
        if (!lesson) continue;
        await saveTeacherJournal(groupId, {
          lesson_date: lesson.lessonDate,
          homework: lesson.homework,
          ...(lessonId in materialEdits ? {
            materialUrl: materialEdits[lessonId],
            materialName: materialEdits[lessonId] ? (materialNames[lessonId] || (detail?.lessonId === lessonId && materialEdits[lessonId] === detail.material ? detail.materialName : 'Dars materiali')) : '',
          } : {}),
          entries: lesson.entries.map((entry) => ({
            student_id: entry.studentId, lesson_grade: entry.lessonGrade, homework_grade: entry.homeworkGrade,
            conduct_grade: entry.conductGrade, attendance: entry.attendance, note: entry.note,
          })),
        });
      }
      setDirty([]); setMaterialEdits({}); setMaterialNames({}); setNotice('Saqlandi');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Jurnalni saqlab bölmadi.'); }
    finally { setSaving(false); }
  }

  function confirmLeave() { return !dirty.length || window.confirm('Saqlanmagan özgarişlar öçib ketadi. Davom etasizmi?'); }
  function shift(amount: number) {
    if (!confirmLeave()) return;
    const next = dateOf(anchor);
    if (period === 'week') next.setDate(next.getDate() + amount * 7); else next.setMonth(next.getMonth() + amount, 1);
    setAnchor(isoOf(next));
  }
  function switchGroup(id: number) { if (id !== groupId && confirmLeave()) navigate(teacherRoute(`/teacher/groups/${id}`)); }
  function changePeriod(next: Period) { if (next !== period && confirmLeave()) setPeriod(next); }
  function goToday() { if (confirmLeave()) setAnchor(today); }

  function onCellKey(event: React.KeyboardEvent, cell: Cell, lessonIndex: number, studentIndex: number) {
    const key = event.key.toLowerCase();
    if (/^[1-5]$/.test(key)) { setGrade(cell, Number(key)); event.preventDefault(); return; }
    if (key === 'n') { setAttendance(cell, 'absent'); event.preventDefault(); return; }
    if (key === 'k') { setAttendance(cell, 'late'); event.preventDefault(); return; }
    if (key === 'q' || key === '+') { setAttendance(cell, 'present'); event.preventDefault(); return; }
    if (key === '0' || key === 'backspace' || key === 'delete') { setGrade(cell, null); event.preventDefault(); return; }
    if (key === 'escape') { setActive(null); return; }
    const move: Record<string, [number, number]> = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
    if (move[key]) {
      const [dx, dy] = move[key];
      tableRef.current?.querySelector<HTMLButtonElement>(`[data-cell="${lessonIndex + dx}-${studentIndex + dy}"]`)?.focus();
      event.preventDefault();
    }
  }

  const selected = selectedLesson;
  const materialValue = selected ? (materialEdits[selected.id] ?? (detail?.lessonId === selected.id ? detail.material : '')) : '';
  const subs = selected && detail?.lessonId === selected.id ? detail.submissions : {};
  const periodLabel = period === 'month'
    ? `${MONTHS[range.start.getMonth()]} ${range.start.getFullYear()}`
    : `${range.start.getDate()} ${MONTHS_GEN[range.start.getMonth()]} – ${range.end.getDate()} ${MONTHS_GEN[range.end.getMonth()]}`;
  const meta = data ? [data.group.subject, data.group.roomName].filter(Boolean).join(' · ') : '';

  return <div className="tp-page tp-jr">
    <header className="tp-jr-head">
      <Link to={teacherRoute('/teacher/groups')} className="tp-icon-btn is-bordered" aria-label="Guruhlarim" title="Guruhlarim"><ArrowLeft size={17} /></Link>
      <div className="tp-ghead-title">{groups.length > 1
          ? <select className="tp-gswitch" aria-label="Guruhni almaştiriş" value={groupId} onChange={(event) => switchGroup(Number(event.target.value))}>{groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}</select>
          : <h1>{data?.group.name ?? 'Jurnal'}</h1>}<p>{data ? `${students.length} öquvçi${meta ? ` · ${meta}` : ''}` : 'Yuklanmoqda…'}</p></div>
      <div className="tp-jr-nav">
        <div className="tp-seg" role="group" aria-label="Davr">
          {(['week', 'month'] as const).map((item) => <button type="button" key={item} className={period === item ? 'is-on is-present' : ''} aria-pressed={period === item} onClick={() => changePeriod(item)}>{item === 'week' ? 'Hafta' : 'Oy'}</button>)}
        </div>
        <button type="button" className="tp-icon-btn is-bordered" aria-label="Oldingi davr" onClick={() => shift(-1)}><ChevronLeft size={17} /></button>
        <b className="tp-jr-period">{periodLabel}</b>
        <button type="button" className="tp-icon-btn is-bordered" aria-label="Keyingi davr" onClick={() => shift(1)}><ChevronRight size={17} /></button>
        <button type="button" className="tp-btn" onClick={goToday}>Bugun</button>
      </div>
    </header>

    {error && <p className="tp-alert" role="alert">{error}</p>}

    {loading ? <div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /><i /></div>
      : !lessons.length ? <div className="tp-card"><div className="tp-empty"><b>Bu davrda dars yöq</b><span>Boşqa oyni tanlang yoki menejer dars rejasini kiritişini kuting.</span></div></div>
      : <>
        {selected && selected.lessonDate <= today && <AttendanceNote window={selected.attendance} />}
        {selected && <div className="tp-jr-lesson">
          <div className="tp-jr-lesson-date"><b>{dateOf(selected.lessonDate).getDate()} {MONTHS_GEN[dateOf(selected.lessonDate).getMonth()]}</b><span>{WEEKDAYS[dateOf(selected.lessonDate).getDay()]}</span></div>
          <div className="tp-topic"><small>Mavzu</small><b>{selected.topic}</b>
            {plan?.status === 'active' && plan.units.length > 0 && <div className="tp-unitpick">
              <select aria-label="Rejadagi mavzu" value={selected.unitId ?? ''} disabled={unitBusy} onChange={(event) => void pickUnit(selected.id, event.target.value)}>
                <option value="">Rejadan mavzu tanlaş…</option>
                {plan.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.position}. {unit.title}</option>)}
              </select>
              <small>{plan.done}/{plan.total} mavzu ötilgan{plan.lastTitle ? ` · oxirgisi: ${plan.lastTitle}` : ''}</small>
              {(() => {
                // Examiner yozgan yo'riqnoma: mavzu qanday o'tiladi va qachon o'tilgan hisoblanadi.
                const unit = plan.units.find((u) => u.id === selected.unitId);
                if (!unit || (!unit.howToTeach && !unit.doneCriteria)) return null;
                return <div className="tp-unitguide">
                  {unit.howToTeach && <p><b>Qanday ötiladi:</b> {unit.howToTeach}</p>}
                  {unit.doneCriteria && <p><b>Ötilgan hisoblanadi:</b> {unit.doneCriteria}</p>}
                </div>;
              })()}
            </div>}
          </div>
          <label className="tp-hw"><small>Uyga vazifa</small><textarea value={selected.homework} maxLength={2000} rows={3} placeholder="Vazifani yozing yoki PDF dan AI bilan töldiring…" onChange={(event) => setHomework(selected.id, event.target.value)} disabled={selected.lessonDate > today || lockFor(selected.id) === 'all'} /></label>
          <button type="button" className="tp-btn" disabled={selected.lessonDate > today || lockFor(selected.id) !== null} onClick={() => allPresent(selected.id)}><Check size={15} /> Hammasi keldi</button>
          {selected.lessonDate <= today && lockFor(selected.id) !== 'all' && <div className="tp-jr-material">
            <input ref={pdfInput} type="file" accept="application/pdf,.pdf" hidden onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void onHomeworkPdf(file, selected); }} />
            <button type="button" className="tp-btn" disabled={pdfBusy} onClick={() => pdfInput.current?.click()} title="PDF material sifatida biriktiriladi, AI undan vazifa matnini yozadi">{pdfBusy ? <LoaderCircle size={15} className="tp-spin" /> : <Sparkles size={15} />} {pdfBusy ? 'AI öqimoqda…' : 'Vazifa PDF dan AI bilan töldiriş'}</button><FileUpload kind="document" label="Dars materiali (PDF, öquvçilar ilovasida körinadi)" value={materialValue} onChange={(url) => setMaterial(selected.id, url)} /></div>}
          {Object.keys(subs).length > 0 && <p className="tp-jr-subs"><Paperclip size={13} /> {Object.keys(subs).length} ta öquvçi javob topşirgan</p>}
        </div>}

        <div className="tp-jr-sheet" ref={tableRef}>
          <table className="tp-jr-table">
            <thead>
              <tr>
                <th className="tp-jr-no">№</th>
                <th className="tp-jr-name">Öquvçi</th>
                {lessons.map((lesson) => {
                  const day = dateOf(lesson.lessonDate);
                  return <th key={lesson.id} className={`tp-jr-col ${lesson.id === selectedId ? 'is-selected' : ''} ${lesson.lessonDate === today ? 'is-today' : ''} ${lesson.lessonDate > today ? 'is-future' : ''}`}>
                    <button type="button" onClick={() => setSelectedId(lesson.id)} title={lesson.topic} aria-pressed={lesson.id === selectedId}>
                      <small>{WEEKDAYS[day.getDay()]}</small><b>{day.getDate()}</b>{period === 'week' && <small>{MONTHS_GEN[day.getMonth()].slice(0, 3)}</small>}
                    </button>
                  </th>;
                })}
                <th className="tp-jr-sum">Ört.</th>
                <th className="tp-jr-sum">Kelmagan</th>
              </tr>
            </thead>
            <tbody>
              {students.map((student, studentIndex) => {
                const grades = lessons.map((lesson) => lesson.entries[studentIndex]?.homeworkGrade).filter((grade): grade is number => grade != null);
                const average = grades.length ? grades.reduce((sum, grade) => sum + grade, 0) / grades.length : null;
                const absences = lessons.filter((lesson) => lesson.entries[studentIndex]?.attendance === 'absent').length;
                return <tr key={student.id}>
                  <td className="tp-jr-no">{studentIndex + 1}</td>
                  <th scope="row" className="tp-jr-name"><Link to={teacherRoute(`/teacher/students/${student.id}`)}>{student.fullName}</Link></th>
                  {lessons.map((lesson, lessonIndex) => {
                    const entry = lesson.entries[studentIndex];
                    const cell: Cell = { lessonId: lesson.id, studentId: student.id };
                    const open = active?.lessonId === lesson.id && active.studentId === student.id;
                    const future = lesson.lessonDate > today;
                    const label = entry.attendance === 'absent' ? 'N' : entry.homeworkGrade != null ? String(entry.homeworkGrade) : '';
                    return <td key={lesson.id} className={`tp-jr-td ${lesson.id === selectedId ? 'is-selected' : ''} ${lesson.lessonDate === today ? 'is-today' : ''}`}>
                      <button type="button" disabled={future} data-cell={`${lessonIndex}-${studentIndex}`}
                        className={`tp-jr-cell is-${entry.attendance} ${entry.homeworkGrade != null ? 'has-grade' : ''} ${lesson.id === selectedId && subs[student.id] ? 'has-sub' : ''}`}
                        aria-label={`${student.fullName}, ${lesson.lessonDate}: ${entry.attendance === 'absent' ? 'kelmadi' : entry.attendance === 'late' ? 'kechikdi' : 'keldi'}${entry.homeworkGrade != null ? `, baho ${entry.homeworkGrade}` : ''}`}
                        onClick={() => { setSelectedId(lesson.id); setActive(open || lockFor(lesson.id) === 'all' ? null : cell); }}
                        onFocus={() => setSelectedId(lesson.id)}
                        onKeyDown={(event) => onCellKey(event, cell, lessonIndex, studentIndex)}>
                        {label || <i aria-hidden="true" />}
                        {entry.attendance === 'late' && <sup>K</sup>}
                      </button>
                      {open && <div className={`tp-jr-pop ${lessonIndex > lessons.length - 3 && lessons.length > 3 ? 'is-right' : ''}`} role="dialog" aria-label="Davomat va baho">
                        <div className="tp-seg">
                          {([['present', 'Keldi'], ['late', 'Keçikdi'], ['absent', 'Kelmadi']] as const).map(([value, text]) => <button type="button" key={value} className={`is-${value} ${entry.attendance === value ? 'is-on' : ''}`} disabled={lockFor(lesson.id) === 'attendance'} onClick={() => setAttendance(cell, value)}>{text}</button>)}
                        </div>
                        <div className="tp-grades">
                          {[1, 2, 3, 4, 5].map((grade) => <button type="button" key={grade} className={entry.homeworkGrade === grade ? 'is-on' : ''} onClick={() => setGrade(cell, entry.homeworkGrade === grade ? null : grade)}>{grade}</button>)}
                        </div>
                        <small>Uyga vazifa bahosi</small>
                        {lesson.id === selectedId && subs[student.id] && <div className="tp-jr-sub">
                          <b><Paperclip size={12} /> Topşirgan javob</b>
                          {subs[student.id].answer && <p>{subs[student.id].answer}</p>}
                          {subs[student.id].fileUrl && <a href={assetUrl(subs[student.id].fileUrl as string)} target="_blank" rel="noreferrer">Faylni oçiş</a>}
                        </div>}
                      </div>}
                    </td>;
                  })}
                  <td className={`tp-jr-sum ${average != null && average < 3 ? 'is-low' : ''}`}>{average != null ? average.toFixed(1) : '—'}</td>
                  <td className={`tp-jr-sum ${absences ? 'is-warn' : ''}`}>{absences || '—'}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>

        <div className="tp-jr-foot">
          <p className="tp-jr-legend"><span><b>N</b> kelmadi</span><span><b>5<sup>K</sup></b> keçikdi</span><span><b>1–5</b> uyga vazifa bahosi</span><span>Klaviatura: <kbd>1–5</kbd> baho, <kbd>N</kbd> kelmadi, <kbd>K</kbd> keçikdi, <kbd>⌫</kbd> tozalaş, <kbd>←↑↓→</kbd> yuriş</span></p>
          <div className="tp-jr-save">
            <span className={notice ? 'tp-saved' : dirty.length ? 'tp-unsaved' : 'tp-hint'}>{notice ? <><Check size={14} /> {notice}</> : dirty.length ? `${dirty.length} ta darsda saqlanmagan özgariş` : ''}</span>
            <button type="button" className="tp-btn is-primary" onClick={() => void save()} disabled={saving || !dirty.length}>{saving ? <LoaderCircle size={15} className="tp-spin" /> : <Save size={15} />} {saving ? 'Saqlanmoqda…' : 'Saqlaş'}</button>
          </div>
        </div>
      </>}
  </div>;
}
