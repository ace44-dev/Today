import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { haptic, telegram } from '../mobile/telegramChrome';
import {
  hrLogin, hrMark, hrMe, hrMonth, hrMyExams, hrStartExam, hrTestsDue, mgDay, mgReview, mgSelfieUrl,
  type DayStatus, type HrEmployee, type HrExamItem, type HrMarkResult, type HrMe, type HrMonth, type HrTestDue, type HrTestKind, type MgDay, type MgItem,
} from './hrApi';
import { clockText, dateKey, durationText, longDate, monthTitle, shiftDate, shiftMonth, timeOf } from './hrTime';
import LeaveTab from './LeaveTab';
import PracticeTab from './PracticeTab';
import TestSheet from './TestSheet';
import ExamSheet from './ExamSheet';
import './telegram-hr.css';

type Session = { token: string; employee: HrEmployee; manager: { role: string; accessToken: string } | null };
type Phase = 'loading' | 'outside' | 'unlinked' | 'error' | 'ready';
type Tab = 'today' | 'month' | 'leave' | 'practice' | 'team';

const FLAG_TEXT: Record<string, string> = {
  outside_geofence: 'Joylaşuv filialdan tashqarida',
  no_geo: 'Joylaşuv aniqlanmadi',
  no_photo: 'Selfi yöq',
  late: 'Kech qoldi',
  early_leave: 'Erta ketdi',
  manual: 'HR qölda belgilangan',
};
const STATUS_TEXT: Record<DayStatus, string> = {
  working: 'Ishda', late: 'Kech qoldi', done: 'Ketdi', absent: 'Kelmadi', upcoming: 'Kutilmoqda', off: 'Dam', leave: 'Ta’tilda', rejected: 'Rad etilgan',
};
const TEAM_ORDER: DayStatus[] = ['late', 'absent', 'working', 'done', 'upcoming', 'leave', 'rejected', 'off'];

/** Server vaqtiga tuzatilgan joriy vaqt (telefon soati noto'g'ri bo'lsa ham to'g'ri ko'rsatadi). */
function useNow(offsetMs: number) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now() + offsetMs), 1000);
    return () => window.clearInterval(timer);
  }, [offsetMs]);
  return now;
}

export default function TelegramHrApp() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [message, setMessage] = useState('');
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<HrMe | null>(null);
  const [tab, setTab] = useState<Tab>('today');
  const [offset, setOffset] = useState(0);

  const loadMe = useCallback(async (token: string) => {
    const data = await hrMe(token);
    setOffset(new Date(data.serverTime).getTime() - Date.now());
    setMe(data);
  }, []);

  useEffect(() => {
    const app = telegram();
    app?.ready?.();
    app?.expand?.();
    document.documentElement.dataset.hrTheme = (app as { colorScheme?: string } | undefined)?.colorScheme === 'dark' ? 'dark' : 'light';
    const initData = app?.initData;
    if (!initData) { setPhase('outside'); return; }
    hrLogin(initData)
      .then(async (result) => {
        if (!result.linked) { setMessage(result.message); setPhase('unlinked'); return; }
        setSession({ token: result.token, employee: result.employee, manager: result.manager });
        await loadMe(result.token);
        setPhase('ready');
      })
      .catch((error: Error) => { setMessage(error.message); setPhase('error'); });
  }, [loadMe]);

  if (phase !== 'ready' || !session || !me) return <Gate phase={phase} message={message} />;

  return (
    <div className="hr-app">
      <main className="hr-main">
        {tab === 'today' && <TodayTab session={session} me={me} offset={offset} reload={() => loadMe(session.token)} />}
        {tab === 'month' && <MonthTab session={session} me={me} />}
        {tab === 'leave' && <LeaveTab token={session.token} today={me.date} />}
        {tab === 'practice' && <PracticeTab token={session.token} />}
        {tab === 'team' && session.manager && <TeamTab token={session.manager.accessToken} today={me.date} />}
      </main>
      <nav className="hr-tabs" aria-label="Bölimlar">
        <button className={tab === 'today' ? 'on' : ''} onClick={() => { haptic.tap(); setTab('today'); }}>Bugun</button>
        <button className={tab === 'month' ? 'on' : ''} onClick={() => { haptic.tap(); setTab('month'); }}>Oy</button>
        <button className={tab === 'leave' ? 'on' : ''} onClick={() => { haptic.tap(); setTab('leave'); }}>Ta’til</button>
        <button className={tab === 'practice' ? 'on' : ''} onClick={() => { haptic.tap(); setTab('practice'); }}>Mashq</button>
        {session.manager && <button className={tab === 'team' ? 'on' : ''} onClick={() => { haptic.tap(); setTab('team'); }}>Nazorat</button>}
      </nav>
    </div>
  );
}

function Gate({ phase, message }: { phase: Phase; message: string }) {
  const text = {
    loading: ['Yuklanmoqda…', ''],
    outside: ['Today HR', 'Davomatni belgilaş uçun ilovani Telegram’dagi @TodayHRbot içidan oçing.'],
    unlinked: ['Raqamingizni ulaşing', message],
    error: ['Kirib bölmadi', message],
    ready: ['', ''],
  }[phase];
  return (
    <div className="hr-gate">
      <h1>{text[0]}</h1>
      {text[1] && <p>{text[1]}</p>}
    </div>
  );
}

/* ---------------- Bugun ---------------- */

function TodayTab({ session, me, offset, reload }: { session: Session; me: HrMe; offset: number; reload: () => Promise<void> }) {
  const now = useNow(offset);
  const [capture, setCapture] = useState<'check-in' | 'check-out' | null>(null);
  const [due, setDue] = useState<HrTestDue | null>(null);
  const [quiz, setQuiz] = useState<HrTestKind | null>(null);
  const [exams, setExams] = useState<HrExamItem[]>([]);
  const [attempt, setAttempt] = useState<number | null>(null);
  const [examError, setExamError] = useState('');
  const today = me.today;
  useEffect(() => { hrMyExams(session.token).then(setExams).catch(() => setExams([])); }, [session.token, attempt]);
  const startExam = async (item: HrExamItem) => {
    setExamError('');
    try { setAttempt(item.attemptId ?? (await hrStartExam(session.token, item.id)).attemptId); } catch (err) { setExamError((err as Error).message); }
  };
  useEffect(() => { hrTestsDue(session.token).then(setDue).catch(() => setDue(null)); }, [session.token, me.state, quiz]);
  const dueKind: HrTestKind | null = due?.inProgress?.kind ?? (due?.assigned ? 'assigned' : due?.probationFinal ? 'probation' : due?.periodic ? 'periodic' : null);
  const first = session.employee.fullName.split(' ')[1] ?? session.employee.fullName;

  let status = '';
  if (!me.startTime) status = 'Smena belgilanmagan. HR bölimi bilan boğlaning.';
  else if (me.state === 'ready') status = me.isWorkDay === false ? 'Bugun dam olış küni' : `Ish ${me.startTime} da boşlanadi`;
  else if (me.state === 'working' && today?.checkInAt) status = `Ishda · ${durationText(Math.max(0, Math.round((now - new Date(today.checkInAt).getTime()) / 60000)))}`;
  else if (today?.checkInAt && today.checkOutAt) status = `Bugun ${durationText(Math.round((new Date(today.checkOutAt).getTime() - new Date(today.checkInAt).getTime()) / 60000))} ishladingiz`;

  return (
    <section className="hr-today">
      <header>
        <p className="hr-hello">Salom, {first}</p>
        <p className="hr-sub">{[me.positionName, me.filialName].filter(Boolean).join(' · ')}</p>
      </header>

      <div className="hr-clock" aria-live="off">
        <time>{clockText(now, true)}</time>
        <span>{longDate(dateKey(now))}</span>
      </div>

      <p className={`hr-status ${me.state}`}>{status}</p>

      <dl className="hr-times">
        <div><dt>Kiriş</dt><dd>{timeOf(today?.checkInAt ?? null)}</dd></div>
        <div><dt>Çiqiş</dt><dd>{timeOf(today?.checkOutAt ?? null)}</dd></div>
        <div><dt>Smena</dt><dd>{me.startTime ? `${me.startTime}–${me.endTime}` : '—'}</dd></div>
      </dl>

      {me.probation && (
        <div className="hr-probation">
          <div className="hr-probation-head"><strong>Sinov muddati</strong><span>{me.probation.paidDays}/{me.probation.days} kun</span></div>
          <div className="hr-probation-bar" role="progressbar" aria-valuemin={0} aria-valuemax={me.probation.days} aria-valuenow={me.probation.paidDays}>
            <i style={{ width: `${Math.min(100, Math.round((me.probation.paidDays / me.probation.days) * 100))}%` }} />
          </div>
          <p>Ishlab topilgan: <b>{new Intl.NumberFormat('uz-UZ').format(me.probation.earned)} söm</b> · kuniga {new Intl.NumberFormat('uz-UZ').format(me.probation.dailyPay)} söm</p>
        </div>
      )}

      {due?.grading && !dueKind && (
        <div className="hr-test-card">
          <p>Yozma javoblaringiz baholanmoqda<span>Natija tez orada ko‘rinadi</span></p>
        </div>
      )}

      {dueKind && (
        <div className="hr-test-card">
          <p>{dueKind === 'assigned' ? (due?.assigned?.paperTitle ?? 'Imtihon') : dueKind === 'probation' ? 'Yakuniy test' : 'Davriy test'}<span>{due?.inProgress ? 'Boşlangan test bor, davom ettiring' : 'Topşirişingiz kerak'}</span></p>
          <button onClick={() => { haptic.tap(); setQuiz(dueKind); }}>{due?.inProgress ? 'Davom etiş' : 'Boşlaş'}</button>
        </div>
      )}

      {exams.length > 0 && (
        <div className="hr-exam-list">
          {exams.map((item) => item.status === 'done' ? (
            <div key={item.id} className="hr-test-card is-done">
              <p>{item.title}<span>{item.needsGrading ? 'Yozma va og‘zaki qismlar baholanmoqda' : `Natija: ${item.score ?? 0} / ${item.maxScore ?? 0} ball${item.level ? ` · Daraja: ${item.level.level}` : ''}`}</span></p>
            </div>
          ) : (
            <div key={item.id} className="hr-test-card">
              <p>{item.title}<span>{item.status === 'started' ? 'Boşlangan imtihon, davom ettiring' : `Fan imtihoni${item.durationMin ? ` · ${item.durationMin} daqiqa` : ''}`}</span></p>
              <button onClick={() => { haptic.tap(); void startExam(item); }}>{item.status === 'started' ? 'Davom etiş' : 'Boşlaş'}</button>
            </div>
          ))}
          {examError && <p className="hr-note">{examError}</p>}
        </div>
      )}

      {today && today.flags.filter((f) => f !== 'manual').length > 0 && (
        <ul className="hr-flags">
          {today.flags.filter((f) => FLAG_TEXT[f]).map((flag) => <li key={flag}>{FLAG_TEXT[flag]}{flag === 'late' && today.lateMin ? ` · ${today.lateMin} daq` : ''}</li>)}
        </ul>
      )}
      {!me.geoReady && <p className="hr-note">Filial joylaşuvi hali kiritilmagan, kiriş menejer tekşiruviga tüşadi.</p>}

      <div className="hr-action">
        {me.state === 'ready' && <button className="hr-go in" onClick={() => setCapture('check-in')}>Kiriş</button>}
        {me.state === 'working' && <button className="hr-go out" onClick={() => setCapture('check-out')}>Çiqiş</button>}
        {me.state === 'done' && <button className="hr-go done" disabled>Bugun yakunlandi</button>}
      </div>

      {quiz && <TestSheet token={session.token} kind={quiz} onClose={() => setQuiz(null)} />}
      {attempt !== null && <ExamSheet token={session.token} attemptId={attempt} onClose={() => setAttempt(null)} />}
      {capture && (
        <CaptureSheet
          kind={capture}
          token={session.token}
          onClose={() => setCapture(null)}
          onDone={async () => { setCapture(null); await reload(); }}
        />
      )}
    </section>
  );
}

type Coords = { lat: number; lng: number; accuracy: number };

function CaptureSheet({ kind, token, onClose, onDone }: { kind: 'check-in' | 'check-out'; token: string; onClose: () => void; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<'starting' | 'live' | 'denied'>('starting');
  const [geo, setGeo] = useState<'wait' | 'ok' | 'off'>('wait');
  const coords = useRef<Coords | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<HrMarkResult | null>(null);

  const startCamera = useCallback(async () => {
    setCamera('starting');
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
      stream.current = media;
      if (video.current) { video.current.srcObject = media; await video.current.play().catch(() => undefined); }
      setCamera('live');
    } catch {
      setCamera('denied');
    }
  }, []);

  useEffect(() => {
    void startCamera();
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => { coords.current = { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy }; setGeo('ok'); },
        () => setGeo('off'),
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
      );
    } else {
      setGeo('off');
    }
    return () => stream.current?.getTracks().forEach((track) => track.stop());
  }, [startCamera]);

  const snap = () => {
    const el = video.current;
    if (!el || !el.videoWidth) return;
    const scale = Math.min(1, 720 / el.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    canvas.getContext('2d')?.drawImage(el, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => { if (blob) { haptic.light(); setShot({ blob, url: URL.createObjectURL(blob) }); } }, 'image/jpeg', 0.82);
  };

  const send = async () => {
    if (!shot) return;
    setSending(true);
    setError('');
    try {
      const value = await hrMark(token, kind, shot.blob, coords.current);
      haptic.success();
      stream.current?.getTracks().forEach((track) => track.stop());
      setResult(value);
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const label = kind === 'check-in' ? 'Kiriş' : 'Çiqiş';
  if (result) {
    const at = result.checkInAt ?? result.checkOutAt ?? null;
    const flags = result.flags.filter((flag) => FLAG_TEXT[flag] && flag !== 'manual');
    return (
      <div className="hr-sheet done">
        <div className="hr-done">
          <svg viewBox="0 0 48 48" width="64" height="64" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <h2>{label} belgilandi</h2>
          <p className="hr-done-time">{timeOf(at)}</p>
          {result.lateMin ? <p>Kechikiş: {result.lateMin} daq</p> : null}
          {result.earlyLeaveMin ? <p>Erta ketiş: {result.earlyLeaveMin} daq</p> : null}
          {flags.filter((flag) => flag !== 'late' && flag !== 'early_leave').map((flag) => <p key={flag} className="hr-warn">{FLAG_TEXT[flag]}: menejer tekşiradi</p>)}
        </div>
        <button className="hr-go in" onClick={onDone}>Tayyor</button>
      </div>
    );
  }

  return (
    <div className="hr-sheet" role="dialog" aria-label={`${label} uçun selfi`}>
      <div className="hr-sheet-bar">
        <button className="hr-ghost" onClick={onClose}>Yopiş</button>
        <span>{label}</span>
        <span className={`hr-geo ${geo}`}>{geo === 'wait' ? 'Joylaşuv…' : geo === 'ok' ? 'Joylaşuv tayyor' : 'Joylaşuv yöq'}</span>
      </div>
      <div className="hr-view">
        {camera === 'denied' ? (
          <div className="hr-denied">
            <p>Kameraga ruxsat berilmadi.</p>
            <p>Telegram sozlamalarida kameraga ruxsat bering va qayta urinib körıng.</p>
            <button className="hr-ghost solid" onClick={() => void startCamera()}>Qayta urinış</button>
          </div>
        ) : (
          <>
            <video ref={video} playsInline muted className={shot ? 'hidden' : ''} />
            {shot && <img src={shot.url} alt="Olingan selfi" />}
            <div className="hr-oval" aria-hidden="true" />
          </>
        )}
      </div>
      {error && <p className="hr-error">{error}</p>}
      {geo === 'off' && !error && <p className="hr-note light">Joylaşuv aniqlanmadi: kiriş menejer tekşiruviga tüşadi.</p>}
      <div className="hr-sheet-foot">
        {!shot ? (
          <button className="hr-shutter" onClick={snap} disabled={camera !== 'live'} aria-label="Suratga olış" />
        ) : (
          <>
            <button className="hr-ghost solid" onClick={() => { setShot(null); setError(''); }} disabled={sending}>Qayta olış</button>
            <button className="hr-go in compact" onClick={() => void send()} disabled={sending}>{sending ? 'Yuborilmoqda…' : 'Yuborış'}</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------- Oy ---------------- */

function MonthTab({ session, me }: { session: Session; me: HrMe }) {
  const [month, setMonth] = useState(me.date.slice(0, 7));
  const [data, setData] = useState<HrMonth | null>(null);
  const [error, setError] = useState('');
  const thisMonth = me.date.slice(0, 7);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError('');
    hrMonth(session.token, month).then((value) => { if (alive) setData(value); }).catch((e: Error) => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [session.token, month]);

  const cells = useMemo(() => {
    const [year, mon] = month.split('-').map(Number);
    const total = new Date(Date.UTC(year, mon, 0)).getUTCDate();
    const lead = (new Date(Date.UTC(year, mon - 1, 1)).getUTCDay() + 6) % 7;
    const byDate = new Map((data?.days ?? []).map((day) => [day.date, day]));
    const list: { key: string; day?: number; tone: string }[] = Array.from({ length: lead }, (_, i) => ({ key: `b${i}`, tone: 'blank' }));
    for (let d = 1; d <= total; d += 1) {
      const date = `${month}-${String(d).padStart(2, '0')}`;
      const record = byDate.get(date);
      const weekday = ((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
      let tone = 'none';
      if (record?.checkInAt) tone = record.lateMin > 0 ? 'late' : 'ok';
      else if (date < me.date && date >= (data?.since ?? '') && me.workDays?.includes(weekday)) tone = 'absent';
      else if (me.workDays && !me.workDays.includes(weekday)) tone = 'off';
      if (date === me.date) tone += ' today';
      list.push({ key: date, day: d, tone });
    }
    return list;
  }, [data, month, me.date, me.workDays]);

  const summary = data?.summary;
  return (
    <section className="hr-month">
      <header className="hr-switch">
        <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Oldingi oy">‹</button>
        <h2>{monthTitle(month)}</h2>
        <button onClick={() => setMonth(shiftMonth(month, 1))} disabled={month >= thisMonth} aria-label="Keyingi oy">›</button>
      </header>

      {summary && (
        <dl className="hr-figures">
          <div><dd>{summary.presentDays}</dd><dt>Kelgan kün</dt></div>
          <div><dd>{summary.lateDays}</dd><dt>Kech qolgan</dt></div>
          <div><dd className={summary.absentDays ? 'bad' : ''}>{summary.absentDays}</dd><dt>Kelmagan</dt></div>
          <div><dd>{Math.round(summary.workedMinutes / 60)}</dd><dt>Soat</dt></div>
        </dl>
      )}

      <div className="hr-cal" role="grid" aria-label="Davomat kalendari">
        {['Dü', 'Se', 'Çö', 'Pa', 'Ju', 'Şa', 'Ya'].map((name) => <span key={name} className="hr-cal-head">{name}</span>)}
        {cells.map((cell) => <span key={cell.key} className={`hr-cell ${cell.tone}`}>{cell.day ?? ''}</span>)}
      </div>
      <p className="hr-legend"><i className="ok" />Vaqtida <i className="late" />Kech <i className="absent" />Kelmadi</p>

      {error && <p className="hr-error">{error}</p>}
      <ul className="hr-days">
        {[...(data?.days ?? [])].reverse().map((day) => (
          <li key={day.date}>
            <span className="d">{Number(day.date.slice(8))}</span>
            <span className="t">{timeOf(day.checkInAt)} – {timeOf(day.checkOutAt)}</span>
            <span className="m">
              {day.lateMin > 0 && <b className="late">+{day.lateMin} daq</b>}
              {day.workedMin > 0 && <em>{durationText(day.workedMin)}</em>}
              {day.reviewStatus === 'rejected' && <b className="bad">Rad etilgan</b>}
            </span>
          </li>
        ))}
        {data && data.days.length === 0 && <li className="empty">Bu oyda yozuv yöq.</li>}
      </ul>
    </section>
  );
}

/* ---------------- Nazorat (menejer) ---------------- */

function TeamTab({ token, today }: { token: string; today: string }) {
  const [date, setDate] = useState(today);
  const [data, setData] = useState<MgDay | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<MgItem | null>(null);

  const load = useCallback(() => {
    setError('');
    return mgDay(token, date).then(setData).catch((e: Error) => setError(e.message));
  }, [token, date]);
  useEffect(() => { void load(); }, [load]);

  const groups = useMemo(() => {
    const items = data?.items ?? [];
    const suspicious = items.filter((item) => item.suspicious);
    const rest = TEAM_ORDER.map((status) => ({ status, rows: items.filter((item) => !item.suspicious && item.dayStatus === status) })).filter((g) => g.rows.length);
    return { suspicious, rest };
  }, [data]);
  const s = data?.summary;

  return (
    <section className="hr-team">
      <header className="hr-switch">
        <button onClick={() => setDate(shiftDate(date, -1))} aria-label="Oldingi kün">‹</button>
        <h2>{date === today ? 'Bugun' : longDate(date)}</h2>
        <button onClick={() => setDate(shiftDate(date, 1))} disabled={date >= today} aria-label="Keyingi kün">›</button>
      </header>

      {s && (
        <dl className="hr-figures">
          <div><dd>{s.present}<small>/{s.total - s.off - s.leave}</small></dd><dt>Kelgan</dt></div>
          <div><dd>{s.late}</dd><dt>Kech</dt></div>
          <div><dd className={s.absent ? 'bad' : ''}>{s.absent}</dd><dt>Kelmadi</dt></div>
          <div><dd className={s.suspicious ? 'warn' : ''}>{s.suspicious}</dd><dt>Şubhali</dt></div>
        </dl>
      )}
      {error && <p className="hr-error">{error}</p>}

      {groups.suspicious.length > 0 && (
        <div className="hr-group">
          <h3>Tekşirish kerak</h3>
          <ul>{groups.suspicious.map((item) => <TeamRow key={item.id} item={item} onOpen={setOpen} />)}</ul>
        </div>
      )}
      {groups.rest.map((group) => (
        <div className="hr-group" key={group.status}>
          <h3>{STATUS_TEXT[group.status]} · {group.rows.length}</h3>
          <ul>{group.rows.map((item) => <TeamRow key={item.id} item={item} onOpen={setOpen} />)}</ul>
        </div>
      ))}
      {data && data.items.length === 0 && <p className="hr-note">Bu filialda faol xodim yöq.</p>}

      {open && <ReviewSheet token={token} item={open} onClose={() => setOpen(null)} onSaved={async () => { setOpen(null); await load(); }} />}
    </section>
  );
}

function TeamRow({ item, onOpen }: { item: MgItem; onOpen: (item: MgItem) => void }) {
  return (
    <li>
      <button onClick={() => onOpen(item)} disabled={!item.attendanceId}>
        <span className="n">{item.fullName}<small>{item.positionName ?? item.filialName ?? ''}</small></span>
        <span className="r">
          <b className={`st ${item.dayStatus}`}>{STATUS_TEXT[item.dayStatus]}</b>
          <small>{item.checkInAt ? `${timeOf(item.checkInAt)}${item.checkOutAt ? ` – ${timeOf(item.checkOutAt)}` : ''}` : item.startTime ? `${item.startTime} da boşlanadi` : 'Smenasiz'}</small>
        </span>
      </button>
    </li>
  );
}

function ReviewSheet({ token, item, onClose, onSaved }: { token: string; item: MgItem; onClose: () => void; onSaved: () => Promise<void> }) {
  const [photos, setPhotos] = useState<{ in?: string; out?: string }>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = item.attendanceId!;

  useEffect(() => {
    const urls: string[] = [];
    let alive = true;
    const grab = async (kind: 'in' | 'out', has: string | null) => {
      if (!has) return;
      try { const url = await mgSelfieUrl(token, id, kind); urls.push(url); if (alive) setPhotos((p) => ({ ...p, [kind]: url })); } catch { /* selfi yöq */ }
    };
    void grab('in', item.checkInPhoto);
    void grab('out', item.checkOutPhoto);
    return () => { alive = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [token, id, item.checkInPhoto, item.checkOutPhoto]);

  const decide = async (status: 'ok' | 'rejected') => {
    setBusy(true);
    setError('');
    try { await mgReview(token, id, status); haptic.success(); await onSaved(); } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <div className="hr-sheet light" role="dialog" aria-label={item.fullName}>
      <div className="hr-sheet-bar"><button className="hr-ghost" onClick={onClose}>Yopiş</button><span>{item.fullName}</span><span /></div>
      <div className="hr-review">
        <div className="hr-shots">
          <figure>{photos.in ? <img src={photos.in} alt="Kiriş selfisi" /> : <div className="hr-noshot">Selfi yöq</div>}<figcaption>Kiriş · {timeOf(item.checkInAt)}</figcaption></figure>
          {item.checkOutAt && <figure>{photos.out ? <img src={photos.out} alt="Çiqiş selfisi" /> : <div className="hr-noshot">Selfi yöq</div>}<figcaption>Çiqiş · {timeOf(item.checkOutAt)}</figcaption></figure>}
        </div>
        <ul className="hr-flags">
          {item.flags.filter((flag) => FLAG_TEXT[flag]).map((flag) => <li key={flag}>{FLAG_TEXT[flag]}{flag === 'outside_geofence' && item.checkInDistM ? ` · ${item.checkInDistM} m` : ''}{flag === 'late' && item.lateMin ? ` · ${item.lateMin} daq` : ''}</li>)}
        </ul>
        {item.reviewStatus && item.reviewStatus !== 'pending' && <p className="hr-note light">Holat: {item.reviewStatus === 'ok' ? 'tasdiqlangan' : 'rad etilgan'}</p>}
        {error && <p className="hr-error">{error}</p>}
      </div>
      <div className="hr-sheet-foot split">
        <button className="hr-ghost solid bad" onClick={() => void decide('rejected')} disabled={busy}>Rad etiş</button>
        <button className="hr-go in compact" onClick={() => void decide('ok')} disabled={busy}>Tasdiqlaş</button>
      </div>
    </div>
  );
}

