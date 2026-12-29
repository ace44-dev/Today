import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, Clock, MessageSquare, UserRound, Wallet } from 'lucide-react';
import MobileTickets from '../MobileTickets';
import { setApiTokenOverride } from '../../services/adminApi';
import { hasNativeBack, haptic, telegram, useNativeBack } from '../mobile/telegramChrome';
import {
  hrBreak, hrLogin, hrMark, hrMe, hrRegisterFace, hrMonth, hrMyExams, hrMyGuideExams, hrStartExam, hrStartGuideExam, hrTestsDue, mgDay, mgSelfieUrl,
  type DayStatus, type HrEmployee, type HrExamItem, type HrGuideExamItem, type HrMarkResult, type HrMe, type HrMonth, type HrTestDue, type HrTestKind, type HrToday, type MgDay, type MgItem,
} from './hrApi';
import { clockText, dateKey, durationText, longDate, monthTitle, shiftDate, shiftMonth, timeOf } from './hrTime';
import LeaveTab from './LeaveTab';
import { geoStatus, latestCoords, onCoords, onGeoStatus, openLocationSettings, retryLocation, startLocation, takeCamera, waitCoords, warmCamera, type Coords, type GeoStatus } from './hrDevice';
import PayTab from './PayTab';
import ProfileTab from './ProfileTab';
import PracticeTab from './PracticeTab';
import { GUIDE_TEXT, preloadFaceGuide, useFaceGuide } from './faceGuide';
import TestSheet from './TestSheet';
import ExamSheet from './ExamSheet';
import './telegram-hr.css';
import { minutesText } from '../../lib/duration';
import { uzNum } from '../../lib/num';

type Session = { token: string; employee: HrEmployee; manager: { role: string; accessToken: string } | null; account?: { userId: number; role: string; accessToken: string } | null };
type Phase = 'loading' | 'outside' | 'unlinked' | 'error' | 'ready';
const TABS: Array<{ id: Tab; label: string; Icon: typeof Clock }> = [
  { id: 'today', label: 'Bugun', Icon: Clock },
  { id: 'month', label: 'Oy', Icon: CalendarDays },
  { id: 'pay', label: 'Oylik', Icon: Wallet },
  { id: 'tickets', label: 'Murojaat', Icon: MessageSquare },
  { id: 'profile', label: 'Profil', Icon: UserRound },
];
/** Profil ichidan ochiladigan bo'limlar: pastki menyuda alohida tab emas. */
const PROFILE_VIEWS: Tab[] = ['leave', 'practice', 'team'];
const VIEW_TITLE: Partial<Record<Tab, string>> = { leave: 'Ta’til va ruxsat', practice: 'O‘qiş va testlar', team: 'Nazorat' };

type Tab = 'today' | 'month' | 'pay' | 'leave' | 'practice' | 'tickets' | 'profile' | 'team';

const FLAG_TEXT: Record<string, string> = {
  permit_late: 'Ruxsat bilan kech keldingiz',
  permit_early: 'Ruxsat bilan erta ketdingiz',
  break_late: 'Tanaffusdan kech qaytdingiz',
  break_auto_closed: '«Tanaffusdan qaytdim» bosilmagan',
  outside_geofence: 'Joylaşuv filialdan tashqarida',
  no_geo: 'Joylaşuv aniqlanmadi',
  geo_weak: 'Joylaşuv aniq emas',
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

const hmTk = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
/** "28.12, 09:00–10:30" (Toshkent vaqti). */
/** Markazdagi imtihon: telefon joylashuvi (server filial ichidaligini tekshiradi). Onlayn imtihonda kerak emas. */
async function examCoords(offline: boolean) {
  if (!offline) return null;
  startLocation();
  return waitCoords(10_000);
}
const examWhen = (item: { startsAt: string | null; endsAt: string | null }) => item.startsAt && item.endsAt
  ? `${new Date(item.startsAt).toLocaleDateString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit' })}, ${hmTk(item.startsAt)}–${hmTk(item.endsAt)}`
  : '';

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
        // Murojaatlar umumiy API orqali yuradi: xodim hisobi tokeni shu ilova xotirasida ishlatiladi.
        setApiTokenOverride(result.account?.accessToken ?? null);
        setSession({ token: result.token, employee: result.employee, manager: result.manager, account: result.account ?? null });
        await loadMe(result.token);
        startLocation(); void warmCamera(); setPhase('ready');
      })
      .catch((error: Error) => { setMessage(error.message); setPhase('error'); });
  }, [loadMe]);

  const inProfileView = PROFILE_VIEWS.includes(tab);
  const backToProfile = useCallback(() => setTab('profile'), []);
  useNativeBack(inProfileView, backToProfile);

  if (phase !== 'ready' || !session || !me) return <Gate phase={phase} message={message} />;
  const activeTab: Tab = inProfileView ? 'profile' : tab;

  return (
    <div className="hr-app">
      <main className="hr-main">
        {inProfileView && (
          <header className="hr-subhead">
            {!hasNativeBack() && <button className="hr-back" onClick={backToProfile} aria-label="Profilga qaytiş"><ChevronLeft size={22} aria-hidden="true" /></button>}
            <h2>{VIEW_TITLE[tab]}</h2>
          </header>
        )}
        {tab === 'today' && <TodayTab session={session} me={me} offset={offset} reload={() => loadMe(session.token)} />}
        {tab === 'month' && <MonthTab session={session} me={me} />}
        {tab === 'pay' && <PayTab token={session.token} />}
        {tab === 'leave' && <LeaveTab token={session.token} today={me.date} />}
        {tab === 'practice' && <PracticeTab token={session.token} />}
        {tab === 'tickets' && session.account && <div className="m-app hr-mt"><MobileTickets meId={session.account.userId} /></div>}
        {tab === 'profile' && <ProfileTab me={me} isManager={!!session.manager} onOpen={(view) => { haptic.tap(); setTab(view); }} />}
        {tab === 'team' && session.manager && <TeamTab token={session.manager.accessToken} today={me.date} />}
      </main>
      <nav className="hr-tabs" aria-label="Bölimlar">
        {TABS.filter((item) => item.id !== 'tickets' || session.account).map(({ id, label, Icon }) => (
          <button key={id} className={activeTab === id ? 'on' : ''} aria-current={activeTab === id ? 'page' : undefined} onClick={() => { haptic.tap(); setTab(id); }}>
            <Icon size={22} strokeWidth={activeTab === id ? 2.3 : 1.8} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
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
  const [capture, setCapture] = useState<'check-in' | 'check-out' | 'face' | null>(null);
  useEffect(() => { if (me.hasFace) preloadFaceGuide(); }, [me.hasFace]);
  const [due, setDue] = useState<HrTestDue | null>(null);
  const [quiz, setQuiz] = useState<HrTestKind | null>(null);
  const [exams, setExams] = useState<HrExamItem[]>([]);
  const [attempt, setAttempt] = useState<number | null>(null);
  const [examError, setExamError] = useState('');
  const [guideExams, setGuideExams] = useState<HrGuideExamItem[]>([]);
  const [guideRun, setGuideRun] = useState<HrGuideExamItem | null>(null);
  const [examBusy, setExamBusy] = useState<string | null>(null);
  const today = me.today;
  useEffect(() => { hrMyExams(session.token).then(setExams).catch(() => setExams([])); }, [session.token, attempt]);
  useEffect(() => { hrMyGuideExams(session.token).then(setGuideExams).catch(() => setGuideExams([])); }, [session.token, guideRun]);
  const startExam = async (item: HrExamItem) => {
    setExamError(''); setExamBusy(`f${item.id}`);
    try {
      const coords = item.attemptId ? null : await examCoords(Boolean(item.place?.startsWith('Offline')));
      setAttempt(item.attemptId ?? (await hrStartExam(session.token, item.id, coords)).attemptId);
    } catch (err) { setExamError((err as Error).message); } finally { setExamBusy(null); }
  };
  // Yo'riqnoma imtihoni: joylashuv (markazda bo'lsa) shu yerda olinadi, test oynasi o'zi boshlaydi.
  const guideCoords = useRef<Awaited<ReturnType<typeof examCoords>>>(null);
  const startGuide = async (item: HrGuideExamItem) => {
    setExamError(''); setExamBusy(`g${item.id}`);
    try {
      guideCoords.current = item.status === 'pending' ? await examCoords(item.mode === 'offline') : null;
      setGuideRun(item);
    } finally { setExamBusy(null); }
  };
  useEffect(() => { hrTestsDue(session.token).then(setDue).catch(() => setDue(null)); }, [session.token, me.state, quiz]);
  const dueKind: HrTestKind | null = due?.inProgress?.kind ?? (due?.assigned ? 'assigned' : due?.probationFinal ? 'probation' : due?.periodic ? 'periodic' : null);
  const first = session.employee.fullName.split(' ')[1] ?? session.employee.fullName;

  const clockMinutes = (() => { const text = clockText(now); const [h, m] = text.split(':').map(Number); return h * 60 + m; })();
  const toMinutes = (value: string | null) => (value ? Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)) : null);
  const startMin = toMinutes(me.startTime);
  const endMin = toMinutes(me.endTime);
  // Tanaffusdan qaytiş bosilmagan bo'lsa, çiqiş smena oxiriga 30 daqiqa qolganda oçiladi (server bilan bir xil).
  const inBreak = Boolean(today?.breakOutAt && !today?.breakInAt);
  const checkoutOpen = !inBreak || endMin === null || clockMinutes >= endMin - 30;
  const dayProgress = startMin !== null && endMin !== null && endMin > startMin ? Math.round(Math.min(100, Math.max(0, ((clockMinutes - startMin) / (endMin - startMin)) * 100))) : null;

  let status = '';
  if (!me.startTime) status = 'Smena belgilanmagan. HR bölimi bilan boğlaning.';
  else if (me.state === 'ready') status = me.isWorkDay === false ? 'Bugun dam olış küni' : `Ish ${me.startTime} da boşlanadi`;
  else if (me.state === 'working' && today?.checkInAt) status = `Ishda · ${durationText(Math.max(0, Math.round((now - new Date(today.checkInAt).getTime()) / 60000)))}`;
  else if (today?.checkInAt && today.checkOutAt) status = `Bugun ${durationText(Math.round((new Date(today.checkOutAt).getTime() - new Date(today.checkInAt).getTime()) / 60000))} ishladingiz`;

  return (
    <section className="hr-today">
      <header className="hr-head">
        <span className="hr-avatar" aria-hidden="true">{session.employee.fullName.split(' ').slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
        <div>
          <p className="hr-hello">Salom, {first}</p>
          <p className="hr-sub">{[me.positionName, me.filialName].filter(Boolean).join(' · ')}</p>
        </div>
      </header>

      <div className={`hr-hero ${me.state}`}>
        <p className={`hr-status ${me.state}`}><i aria-hidden="true" />{status}</p>
        <div className="hr-clock" aria-live="off">
          <time>{clockText(now, true)}</time>
          <span>{longDate(dateKey(now))}</span>
        </div>
        {dayProgress !== null && (
          <div className="hr-day" role="progressbar" aria-label="Ish kuni" aria-valuemin={0} aria-valuemax={100} aria-valuenow={dayProgress}>
            <i style={{ width: `${dayProgress}%` }} />
            <span>{me.startTime?.slice(0, 5)}</span><span>{me.endTime?.slice(0, 5)}</span>
          </div>
        )}
      </div>

      <dl className="hr-times">
        <div><dt>Kiriş</dt><dd>{timeOf(today?.checkInAt ?? null)}</dd></div>
        <div><dt>Çiqiş</dt><dd>{timeOf(today?.checkOutAt ?? null)}</dd></div>
        <div><dt>Smena</dt><dd>{me.startTime ? `${me.startTime}–${me.endTime}` : '—'}</dd></div>
      </dl>
      {me.breakStart && me.breakEnd && (() => {
        // Tanaffus: ovqatlanish vaqti. Hozir shu vaqt bo'lsa ajratib ko'rsatiladi.
        const hm = clockText(now);
        const onBreak = hm >= me.breakStart && hm < me.breakEnd;
        return <p className={`hr-note${onBreak ? ' hr-break-now' : ''}`}>{onBreak ? 'Hozir tanaffus vaqti' : 'Tanaffus (ovqatlaniş)'}: {me.breakStart}–{me.breakEnd}</p>;
      })()}
      {me.breakStart && me.breakEnd && me.state === 'working' && today && <BreakButtons token={session.token} today={today} breakStart={me.breakStart} breakEnd={me.breakEnd} reload={reload} />}

      {me.probation && (
        <div className="hr-probation">
          <div className="hr-probation-head"><strong>Sinov muddati</strong><span>{me.probation.paidDays}/{me.probation.days} kun</span></div>
          <div className="hr-probation-bar" role="progressbar" aria-valuemin={0} aria-valuemax={me.probation.days} aria-valuenow={me.probation.paidDays}>
            <i style={{ width: `${Math.min(100, Math.round((me.probation.paidDays / me.probation.days) * 100))}%` }} />
          </div>
          <p>Ishlab topilgan: <b>{uzNum.format(me.probation.earned)} söm</b> · kuniga {uzNum.format(me.probation.dailyPay)} söm</p>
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

      {(exams.length > 0 || guideExams.length > 0) && (
        <div className="hr-exam-list">
          <p className="hr-exam-head">Imtihonlarim</p>
          {guideExams.map((item) => item.status === 'missed' ? (
            <div key={`g${item.id}`} className="hr-test-card is-done">
              <p>{item.title}<span>Imtihon vaqtida kirilmadi ({examWhen(item)})</span></p>
            </div>
          ) : item.status === 'done' ? (
            <div key={`g${item.id}`} className="hr-test-card is-done">
              <p>{item.title}<span>Natija: {item.percent ?? 0} % · {item.passed ? 'Ötdingiz' : `Ötolmadingiz (kerak ${item.passPercent} %)`}</span></p>
            </div>
          ) : (
            <div key={`g${item.id}`} className="hr-test-card">
              <p>{item.title}<span>{item.status === 'started' ? 'Boşlangan imtihon, davom ettiring' : `${item.questionCount} ta savol · ötiş ${item.passPercent} %`}</span>
                {item.status !== 'started' && <span>Boşlaş: {examWhen(item)}{item.durationMin ? ` · ${item.durationMin} daqiqa` : ''} · {item.mode === 'offline' ? item.place.replace(/^Offline: /, 'Markazda: ') : 'Onlayn'}</span>}</p>
              {(() => {
                const early = Date.now() < new Date(item.startsAt).getTime();
                if (item.status === 'pending' && early) return <button disabled>{`${hmTk(item.startsAt)} da`}</button>;
                const busy = examBusy === `g${item.id}`;
                return <button disabled={busy} onClick={() => { haptic.tap(); void startGuide(item); }}>{busy ? 'Joylaşuv…' : item.status === 'started' ? 'Davom etiş' : 'Boşlaş'}</button>;
              })()}
            </div>
          ))}
          {exams.map((item) => item.status === 'missed' ? (
            <div key={item.id} className="hr-test-card is-done">
              <p>{item.title}<span>Imtihon vaqtida kirilmadi{item.endsAt ? ` (${examWhen(item)})` : ''}</span></p>
            </div>
          ) : item.status === 'done' ? (
            <div key={item.id} className="hr-test-card is-done">
              <p>{item.title}<span>{item.needsGrading ? 'Yozma va og‘zaki qismlar baholanmoqda' : `Natija: ${item.score ?? 0} / ${item.maxScore ?? 0} ball${item.level ? ` · Daraja: ${item.level.level}` : ''}`}</span></p>
            </div>
          ) : (
            <div key={item.id} className="hr-test-card">
              <p>{item.title}<span>{item.status === 'started' ? 'Boşlangan imtihon, davom ettiring' : `Oylik fan imtihoni${item.durationMin ? ` · ${item.durationMin} daqiqa` : ''}`}</span>
                {item.startsAt && item.status !== 'started' && <span>Boşlaş: {examWhen(item)}{item.place ? ` · ${item.place.replace(/^Offline: /, 'Markazda: ').replace(/^Online$/, 'Onlayn')}` : ''}</span>}</p>
              {(() => {
                // Vaqti kelmagan imtihonni boshlab bo'lmaydi; markazdagi imtihon faqat filial ichida boshlanadi.
                const early = item.startsAt ? Date.now() < new Date(item.startsAt).getTime() : false;
                if (item.status === 'pending' && early) return <button disabled>{`${hmTk(item.startsAt!)} da`}</button>;
                return <button disabled={examBusy === `f${item.id}`} onClick={() => { haptic.tap(); void startExam(item); }}>{examBusy === `f${item.id}` ? 'Joylaşuv…' : item.status === 'started' ? 'Davom etiş' : 'Boşlaş'}</button>;
              })()}
            </div>
          ))}
          {examError && <p className="hr-note">{examError}</p>}
        </div>
      )}

      {today && today.flags.filter((f) => f !== 'manual').length > 0 && (
        <ul className="hr-flags">
          {today.flags.filter((f) => FLAG_TEXT[f]).map((flag) => <li key={flag}>{FLAG_TEXT[flag]}{flag === 'late' && today.lateMin ? ` · ${minutesText(today.lateMin)}` : ''}</li>)}
        </ul>
      )}
      {!me.hasFace && <p className="hr-note hr-warn-box">Yuzingiz hali ro‘yxatdan ötmagan. Pastdagi tugmani bosing: kamera yuzingizni tekşiradi va saqlaydi. Keyin kiriş va çiqişni belgilay olasiz.</p>}
      {!me.geoReady && <p className="hr-note">Filial joylaşuvi hali kiritilmagan, kiriş menejer tekşiruviga tüşadi.</p>}

      <div className="hr-action">
        {!me.hasFace && <button className="hr-go in" onClick={() => setCapture('face')}>Yuzni ro‘yxatdan ötkaziş</button>}
        {me.hasFace && me.state === 'ready' && <button className="hr-go in" onClick={() => setCapture('check-in')}>Kiriş</button>}
        {me.hasFace && me.state === 'working' && checkoutOpen && <button className="hr-go out" onClick={() => setCapture('check-out')}>Çiqiş</button>}
        {me.hasFace && me.state === 'working' && !checkoutOpen && <p className="hr-note">Tanaffusdasiz. «Tanaffusdan qaytdim» ni bosing; esdan çiqsa, smena tugaşiga 30 daqiqa qolganda çiqiş tugmasi çiqadi.</p>}
        {me.hasFace && me.state === 'done' && <button className="hr-go done" disabled>Bugun yakunlandi</button>}
      </div>

      {quiz && <TestSheet token={session.token} kind={quiz} onClose={() => setQuiz(null)} />}
      {attempt !== null && <ExamSheet token={session.token} attemptId={attempt} onClose={() => setAttempt(null)} />}
      {guideRun && <TestSheet token={session.token} kind="guide" heading={guideRun.title}
        start={() => hrStartGuideExam(session.token, guideRun.id, guideCoords.current)} onClose={() => setGuideRun(null)} />}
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

/** Tanaffus tugmalari: chiqishda va qaytishda bosiladi. Kech qaytilgan daqiqalar jarimaga yoziladi. */
/** Toshkent vaqti bo'yicha hozirgi daqiqa (kun boshidan). */
const nowMinutesTashkent = () => {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  return h * 60 + m;
};
const hmToMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };

function BreakButtons({ token, today, breakStart, breakEnd, reload }: { token: string; today: HrToday; breakStart: string; breakEnd: string; reload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mark = async (action: 'out' | 'in') => {
    setBusy(true); setError('');
    try {
      startLocation();
      const coords = await waitCoords(10_000);
      await hrBreak(token, action, coords);
      haptic.tap();
      await reload();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };
  if (today.breakInAt) {
    return <p className={`hr-note${(today.breakLateMin ?? 0) > 0 ? ' hr-warn-box' : ''}`}>Tanaffus: {timeOf(today.breakOutAt ?? null)}–{timeOf(today.breakInAt)}{(today.breakLateMin ?? 0) > 0 ? ` · ${minutesText(today.breakLateMin ?? 0)} kech qaytdingiz` : ' · vaqtida qaytdingiz'}</p>;
  }
  // Tanaffusning yarmi o'tgan bo'lsa «chiqdim» so'ralmaydi: faqat «qaytdim» (server ham shunday qabul qiladi).
  const returnOnly = !today.breakOutAt && nowMinutesTashkent() >= (hmToMin(breakStart) + hmToMin(breakEnd)) / 2;
  const returning = Boolean(today.breakOutAt) || returnOnly;
  return (
    <div className="hr-break">
      {returnOnly
        ? <p className="hr-note hr-break-now">Tanaffus yarmidan ötdi. Qaytganingizda «Tanaffusdan qaytdim» ni bosing ({breakEnd} gaça, keyin har daqiqa kechikiş jarimaga yoziladi).</p>
        : today.breakOutAt
        ? <p className="hr-note hr-break-now">Siz tanaffusdasiz ({timeOf(today.breakOutAt)} dan). {breakEnd} gaça qayting, keyin har daqiqa kechikiş jarimaga yoziladi.</p>
        : <p className="hr-note">Ovqatlanişga çiqayotganda tugmani bosing, qaytganda yana bosing.</p>}
      <button type="button" className="hr-go compact" disabled={busy} onClick={() => void mark(returning ? 'in' : 'out')}>
        {busy ? 'Joylaşuv tekşirilmoqda…' : returning ? 'Tanaffusdan qaytdim' : 'Tanaffusga çiqdim'}
      </button>
      {error && <p className="hr-error">{error}</p>}
    </div>
  );
}

function CaptureSheet({ kind, token, onClose, onDone }: { kind: 'check-in' | 'check-out' | 'face'; token: string; onClose: () => void; onDone: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [camera, setCamera] = useState<'starting' | 'live' | 'denied'>('starting');
  const [geo, setGeo] = useState<GeoStatus>(() => (latestCoords() ? 'ok' : geoStatus() === 'ok' ? 'wait' : geoStatus()));
  const coords = useRef<Coords | null>(null);
  const [shot, setShot] = useState<{ blob: Blob; url: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<HrMarkResult | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);

  const startCamera = useCallback(async () => {
    setCamera('starting');
    try {
      const media = await takeCamera();
      stream.current = media;
      if (video.current) { video.current.srcObject = media; await video.current.play().catch(() => undefined); }
      setCamera('live');
    } catch {
      setCamera('denied');
    }
  }, []);

  useEffect(() => {
    void startCamera();
    const ready = latestCoords();
    if (ready) { coords.current = ready; setGeo('ok'); setAccuracy(Math.round(ready.accuracy)); }
    const off = onCoords((value) => { coords.current = value; setGeo('ok'); setAccuracy(Math.round(value.accuracy)); });
    const offStatus = onGeoStatus((value) => { if (!coords.current) setGeo(value); });
    void waitCoords(15_000).then((value) => { if (!value && !coords.current) setGeo((current) => (current === 'wait' ? 'off' : current)); });
    return () => { off(); offStatus(); stream.current?.getTracks().forEach((track) => track.stop()); };
  }, [startCamera]);

  const [faceDone, setFaceDone] = useState(false);
  const isFace = kind === 'face';

  /** Kamera kadrini JPEG ga oladi (ko'rinish kabi akslantirilgan). */
  const grab = (): Promise<Blob | null> => new Promise((resolve) => {
    const el = video.current;
    if (!el || !el.videoWidth) { resolve(null); return; }
    const scale = Math.min(1, 720 / el.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    const context = canvas.getContext('2d');
    context?.translate(canvas.width, 0);
    context?.scale(-1, 1);
    context?.drawImage(el, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.9);
  });

  /** Ro'yxatdan o'tish: jonli tekshiruvdan keyin 3 ta kadr (0,3 soniya oralig'ida) olinadi va saqlanadi. */
  const captureFace = async () => {
    const frames: Blob[] = [];
    for (let i = 0; i < 3; i++) {
      const blob = await grab();
      if (blob) frames.push(blob);
      if (i < 2) await new Promise((r) => setTimeout(r, 300));
    }
    if (!frames.length) return;
    haptic.light();
    setShot({ blob: frames[0], url: URL.createObjectURL(frames[0]) });
    setSending(true);
    setError('');
    try {
      await hrRegisterFace(token, frames);
      haptic.success();
      stream.current?.getTracks().forEach((track) => track.stop());
      setFaceDone(true);
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
      setShot(null);
    } finally {
      setSending(false);
    }
  };

  const snap = (auto = false) => {
    const el = video.current;
    if (!el || !el.videoWidth) return;
    const scale = Math.min(1, 720 / el.videoWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(el.videoWidth * scale);
    canvas.height = Math.round(el.videoHeight * scale);
    const context = canvas.getContext('2d');
    // Ko'rinish (oyna kabi) bilan bir xil: old kamera tasviri akslantirilgan ko'rsatiladi, rasm ham shunday saqlanadi.
    context?.translate(canvas.width, 0);
    context?.scale(-1, 1);
    context?.drawImage(el, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      haptic.light();
      const next = { blob, url: URL.createObjectURL(blob) };
      setShot(next);
      // Jonli tekshiruvdan o'tgan surat darhol yuboriladi: tugma bosish shart emas.
      if (auto) void send(next);
    }, 'image/jpeg', 0.85);
  };
  const guide = useFaceGuide(video, camera === 'live' && !shot && !sending, () => { if (isFace) void captureFace(); else snap(true); });

  /** Brauzer kamerasi ruxsat bermasa: telefonning o'z kamera ilovasi orqali (ruxsat so'ralmaydi). */
  const fromFile = (file: File | undefined) => {
    if (!file) return;
    const image = new Image();
    const src = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 720 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(src);
      canvas.toBlob((blob) => { if (blob) setShot({ blob, url: URL.createObjectURL(blob) }); }, 'image/jpeg', 0.82);
    };
    image.src = src;
  };

  async function send(photo = shot) {
    if (!photo) return;
    setSending(true);
    setError('');
    try {
      if (kind === 'face') { await hrRegisterFace(token, [photo.blob]); haptic.success(); stream.current?.getTracks().forEach((track) => track.stop()); setFaceDone(true); return; }
      // Joylashuvsiz yuborilmaydi: aks holda yozuv qo'lda tekshiruvga tushardi.
      if (!coords.current) coords.current = await waitCoords(8000);
      if (!coords.current) {
        setError(geo === 'denied' ? 'Joylaşuvga ruxsat berilmagan. Pastdagi tugma bilan ruxsat bering.' : 'Joylaşuv olinmadi. Telefonda joylaşuvni (GPS) yoqing va qayta urining.');
        return;
      }
      const value = await hrMark(token, kind, photo.blob, coords.current);
      haptic.success();
      stream.current?.getTracks().forEach((track) => track.stop());
      setResult(value);
    } catch (e) {
      haptic.error();
      setError((e as Error).message);
      setShot(null);
    } finally {
      setSending(false);
    }
  }

  const label = kind === 'check-in' ? 'Kiriş' : kind === 'check-out' ? 'Çiqiş' : 'Yuzni ro‘yxatdan ötkaziş';
  if (faceDone) {
    return (
      <div className="hr-sheet done">
        <div className="hr-done">
          <svg viewBox="0 0 48 48" width="64" height="64" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <h2>Yuz ro‘yxatdan ötdi</h2>
          <p>Endi kiriş va çiqişni belgilaşingiz mumkin.</p>
        </div>
        <button className="hr-go in" onClick={onDone}>Tayyor</button>
      </div>
    );
  }
  if (result) {
    const at = result.checkInAt ?? result.checkOutAt ?? null;
    const flags = result.flags.filter((flag) => FLAG_TEXT[flag] && flag !== 'manual');
    return (
      <div className="hr-sheet done">
        <div className="hr-done">
          <svg viewBox="0 0 48 48" width="64" height="64" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M14 25l7 7 13-15" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <h2>{label} belgilandi</h2>
          <p className="hr-done-time">{timeOf(at)}</p>
          {result.lateMin ? <p>Kechikiş: {minutesText(result.lateMin)}</p> : null}
          {result.earlyLeaveMin ? <p>Erta ketiş: {minutesText(result.earlyLeaveMin)}</p> : null}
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
        {!isFace && <span className={`hr-geo ${geo === 'ok' && accuracy !== null && accuracy > 150 ? 'wait' : geo}`}>{geo === 'wait' ? 'Joylaşuv…' : geo === 'ok' ? (accuracy !== null && accuracy > 150 ? `Joylaşuv aniq emas (±${accuracy} m)` : `Joylaşuv tayyor${accuracy !== null ? ` (±${accuracy} m)` : ''}`) : 'Joylaşuv yöq'}</span>}
      </div>
      <div className="hr-view">
        {camera === 'denied' && !shot ? (
          <div className="hr-denied">
            <p>Kameraga ruxsat berilmadi.</p>
            <p>Telegram sozlamalarida kameraga ruxsat bering va qayta urinib körıng.</p>
            <button className="hr-ghost solid" onClick={() => void startCamera()}>Qayta urinış</button>
            {/* Ro'yxatdan o'tishda faqat jonli kamera: galereyadagi rasm bilan o'tib bo'lmaydi. */}
            {!isFace && <label className="hr-ghost solid hr-file">Telefon kamerasi bilan olış
              <input type="file" accept="image/*" capture="user" hidden onChange={(event) => fromFile(event.target.files?.[0])} />
            </label>}
          </div>
        ) : (
          <>
            <video ref={video} playsInline muted className={shot ? 'hidden' : ''} />
            {shot && <img src={shot.url} alt="Olingan selfi" />}
            <div className={`hr-oval ${guide === 'blink' ? 'good' : ''}`} aria-hidden="true" />
            {camera === 'live' && <p className={`hr-guide-tip ${guide === 'blink' ? 'good' : ''}`} aria-live="polite">{sending ? 'Yuz tekşirilmoqda…' : shot ? 'Surat olindi' : GUIDE_TEXT[guide]}</p>}
          </>
        )}
      </div>
      {error && <p className="hr-error">{error}</p>}
      {!isFace && geo === 'ok' && accuracy !== null && accuracy > 150 && !error && <p className="hr-note light">Joylaşuv aniq emas: telefonda GPS ni yoqing yoki ochiq joyga çiqing.</p>}
      {!isFace && (geo === 'off' || geo === 'denied') && <div className="hr-geo-fix">
        <p>{geo === 'denied' ? 'Telegram’ga joylaşuvga ruxsat berilmagan.' : 'Joylaşuv olinmadi: telefonda joylaşuv (GPS) öçiq bölishi mumkin.'}</p>
        <div>
          {geo === 'denied' && <button className="hr-ghost solid" onClick={() => { if (!openLocationSettings()) retryLocation(); }}>Ruxsat beriş</button>}
          <button className="hr-ghost solid" onClick={() => { setGeo('wait'); setError(''); retryLocation(); }}>Qayta urinış</button>
        </div>
      </div>}
      <div className="hr-sheet-foot">
        {!shot ? (
          guide === 'unavailable'
            ? <button className="hr-shutter" onClick={() => snap()} disabled={camera !== 'live'} aria-label="Suratga olış" />
            : <p className="hr-note light">Surat o‘zi olinadi va yuboriladi.</p>
        ) : !sending && (
          <>
            <button className="hr-ghost solid" onClick={() => { setShot(null); setError(''); }}>Qayta olış</button>
            <button className="hr-go in compact" onClick={() => void send()}>Yuborış</button>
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
              {day.lateMin > 0 && <b className="late">+{minutesText(day.lateMin)}</b>}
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

      {open && <ReviewSheet token={token} item={open} onClose={() => setOpen(null)} />}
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

function ReviewSheet({ token, item, onClose }: { token: string; item: MgItem; onClose: () => void }) {
  const [photos, setPhotos] = useState<{ in?: string; out?: string }>({});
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
        <p className="hr-note light">Davomat avtomatik tekşiriladi: yuz va joylaşuvdan ötmagan kiriş yozilmaydi.</p>
      </div>
    </div>
  );
}

