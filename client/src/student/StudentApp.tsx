import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { assetUrl } from '../services/siteApi';
import {
  BookOpen, BookOpenCheck, Check, ChevronRight, CircleUserRound, Clock, Coins, Flame, Gift, Home, Lock, LogOut,
  Paperclip, Send, ShoppingBag, Sparkles, Star, Ticket, UserRound,
} from 'lucide-react';
import MobileLogin from '../telegram/mobile/MobileLogin';
import { Empty, Loading, Notice, ScreenHeader, Section, Sheet, TabBar } from '../telegram/mobile/ui';
import { haptic, telegram, useTelegramChrome } from '../telegram/mobile/telegramChrome';
import '../telegram/telegram-teacher.css';
import './student-app.css';
import {
  buyShopItem, getStudentDashboard, getStudentHomework, getStudentMe, getStudentShop, getStudentUser, isStudentLoggedIn,
  loginStudent, logoutStudent, submitHomework, uploadStudentFile,
  type HomeworkItem, type ShopData, type StudentDashboard, type StudentProfile, type StudentUser,
} from './studentApi';

type View = 'login' | 'home' | 'homework' | 'shop' | 'profile';
type TabView = Exclude<View, 'login'>;
type HomeworkFilter = 'all' | 'open' | 'pending' | 'approved';

const monthNames = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const monthFull = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const weekdaysFull = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
const parseLocal = (value: string) => {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
};
const fmtDate = (value: string) => `${parseLocal(value).getDate()} ${monthNames[parseLocal(value).getMonth()]}`;
const monthShort = (value: string) => monthNames[parseLocal(value).getMonth()];
const todayLabel = () => {
  const now = new Date();
  const day = weekdaysFull[now.getDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${now.getDate()}-${monthFull[now.getMonth()]}`;
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const subjectOf = (groupName: string) => groupName.split('·')[1]?.trim() || groupName.split('·')[0]?.trim() || 'Dars';
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const statusMeta: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Tekshirilmoqda', tone: 'wait' },
  approved: { label: 'Tasdiqlangan', tone: 'ok' },
  rejected: { label: 'Qaytarilgan', tone: 'bad' },
};

function giftIcon(title: string) {
  const t = title.toLowerCase();
  if (t.includes('dars')) return <Ticket size={17} />;
  if (t.includes('kitob')) return <BookOpen size={17} />;
  if (t.includes('belgi')) return <Sparkles size={17} />;
  return <Gift size={17} />;
}


export default function StudentApp() {
  const [view, setView] = useState<View>('login');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [user, setUser] = useState<StudentUser | null>(getStudentUser());
  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [shop, setShop] = useState<ShopData | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [openHomework, setOpenHomework] = useState<number | null>(null);
  const [answer, setAnswer] = useState('');
  const [hwFile, setHwFile] = useState('');
  const [hwFileBusy, setHwFileBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [buying, setBuying] = useState<number | null>(null);
  const [hwFilter, setHwFilter] = useState<HomeworkFilter>('all');
  useTelegramChrome('#f3f9ec');

  const loadDashboard = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [dash, hw, shopData] = await Promise.all([getStudentDashboard(), getStudentHomework().catch(() => null), getStudentShop().catch(() => null)]);
      setDashboard(dash);
      if (hw) setHomework(hw.homework);
      if (shopData) setShop(shopData);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  const loadHomework = useCallback(async () => {
    setLoading(true); setError('');
    try { setHomework((await getStudentHomework()).homework); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Vazifalar yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  const loadShop = useCallback(async () => {
    setLoading(true); setError('');
    try { setShop(await getStudentShop()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Do‘kon yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  const loadProfile = useCallback(async () => {
    setLoading(true); setError('');
    try {
      setProfile(await getStudentMe());
      const hw = await getStudentHomework().catch(() => null);
      if (hw) setHomework(hw.homework);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Profil yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (isStudentLoggedIn()) {
      setView('home'); setUser(getStudentUser());
      void loadDashboard();
    }
  }, [loadDashboard]);

  async function handleLogin() {
    if (!code.trim() || !password) { setError('Kod va parolni kiriting.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await loginStudent(code, password);
      setUser(result.user); setView('home'); void loadDashboard();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Kirishda xatolik.'); }
    finally { setBusy(false); }
  }

  function signOut() {
    logoutStudent(); setView('login'); setUser(null); setDashboard(null); setHomework([]); setShop(null); setProfile(null);
    setError(''); setNotice(''); setAnswer(''); setCode(''); setPassword('');
  }

  function goTab(tab: TabView) {
    setView(tab); setError(''); setNotice(''); setOpenHomework(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (tab === 'homework') void loadHomework();
    if (tab === 'shop') void loadShop();
    if (tab === 'profile') void loadProfile();
  }

  async function handleSubmit(lessonId: number) {
    if (!answer.trim() && !hwFile) { setError('Javob matnini kiriting yoki fayl biriktiring.'); return; }
    setSubmitting(true); setError(''); setNotice('');
    try {
      const result = await submitHomework(lessonId, answer, hwFile);
      setNotice(`Yuborildi · +${result.coinsAwarded} coin`);
      setAnswer(''); setHwFile(''); setOpenHomework(null);
      void loadHomework(); void loadDashboard();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Yuborilmadi.'); }
    finally { setSubmitting(false); }
  }

  async function handleBuy(itemId: number) {
    setBuying(itemId); setError(''); setNotice('');
    try {
      const result = await buyShopItem(itemId);
      setNotice(`"${result.title}" — ${result.coinsLeft} coin qoldi`);
      void loadShop(); void loadDashboard();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Xarid bo‘lmadi.'); }
    finally { setBuying(null); }
  }

  const firstName = (dashboard?.student.fullName ?? user?.fullName ?? '').split(' ')[0];
  const initials = initialsOf(dashboard?.student.fullName ?? user?.fullName ?? 'O');
  const activeTab: TabView = view === 'login' ? 'home' : view;
  const coins = dashboard?.coins ?? shop?.coins ?? profile?.coins ?? 0;
  const pendingHomework = homework.filter((h) => !h.submissionStatus || h.submissionStatus === 'rejected').length;
  const waitingHomework = homework.filter((h) => h.submissionStatus === 'pending').length;
  const approvedHomework = homework.filter((h) => h.submissionStatus === 'approved').length;
  const streakCount = dashboard?.streak ?? profile?.streak ?? 0;
  const gradedRecent = (dashboard?.recentGrades ?? []).filter((grade) => grade.lessonGrade != null);
  const recentAverage = gradedRecent.length
    ? gradedRecent.reduce((sum, grade) => sum + (grade.lessonGrade ?? 0), 0) / gradedRecent.length
    : null;
  const unlockedBadges = [
    profile ? profile.streak >= 3 : false,
    (profile?.averageGrade ?? 0) >= 4.5,
    (profile?.coins ?? 0) >= 100,
    homework.some((h) => h.submissionStatus === 'approved'),
  ].filter(Boolean).length;
  const filteredHomework = homework.filter((item) => {
    if (hwFilter === 'open') return !item.submissionStatus || item.submissionStatus === 'rejected';
    if (hwFilter === 'pending') return item.submissionStatus === 'pending';
    if (hwFilter === 'approved') return item.submissionStatus === 'approved';
    return true;
  });
  const homeworkFilters: Array<{ id: HomeworkFilter; label: string; count: number }> = [
    { id: 'all', label: 'Barchasi', count: homework.length },
    { id: 'open', label: 'Bajarilmagan', count: pendingHomework },
    { id: 'pending', label: 'Tekshirilmoqda', count: waitingHomework },
    { id: 'approved', label: 'Tasdiqlangan', count: approvedHomework },
  ];
  const nextLesson = dashboard?.upcomingLessons[0];
  const allGrades = dashboard?.recentGrades ?? [];
  const todayGrades = allGrades.filter((grade) => grade.lessonDate === todayIso());
  const latestDate = allGrades[0]?.lessonDate;
  const shownGrades = todayGrades.length ? todayGrades : allGrades.filter((grade) => grade.lessonDate === latestDate);
  const todoHomework = homework.filter((item) => !item.submissionStatus || item.submissionStatus === 'rejected').sort((a, b) => b.lessonDate.localeCompare(a.lessonDate));
  const firstTodo = todoHomework[0];
  const myRank = dashboard ? dashboard.leaderboard.findIndex((entry) => entry.fullName === dashboard.student.fullName) : -1;
  const goalItem = shop ? ([...shop.items].sort((a, b) => a.costCoins - b.costCoins).find((item) => item.costCoins > coins) ?? null) : null;
  const affordable = shop ? shop.items.filter((item) => item.costCoins <= coins).length : 0;
  const rankList = profile?.leaderboard ?? [];
  function startHomework(item: HomeworkItem) {
    setView('homework'); setError(''); setNotice('');
    window.scrollTo({ top: 0, behavior: 'auto' });
    setOpenHomework(item.lessonId); setAnswer(item.submissionAnswer ?? ''); setHwFile(item.submissionFileUrl ?? '');
  }
  const openItem = homework.find((item) => item.lessonId === openHomework) ?? null;

  useEffect(() => {
    const color = view === 'home' ? '#1f8f4a' : '#f3f9ec';
    try { telegram()?.setHeaderColor?.(color); telegram()?.setBackgroundColor?.(view === 'home' ? '#f3f9ec' : color); } catch { /* eski Telegram */ }
  }, [view]);
  useEffect(() => {
    const previous = document.body.style.background;
    document.body.style.background = '#f3f9ec';
    return () => { document.body.style.background = previous; };
  }, []);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3200); return () => window.clearTimeout(timer); }, [notice]);

  if (view === 'login') return <MobileLogin
    role="O‘quvchi" title="Xush kelibsiz" subtitle="Baholar, uyga vazifalar va coinlaringiz — hammasi bitta joyda."
    identifier={{ label: 'Kod', placeholder: '7S-009', icon: <UserRound size={20} />, value: code, onChange: (value) => setCode(value.toUpperCase()), autoCapitalize: 'characters', autoComplete: 'username' }}
    password={password} onPassword={setPassword} busy={busy} error={error} onSubmit={() => void handleLogin()}
    hint="Kod va parolni sinf rahbaridan oling" restoreChrome="#faf6ee" />;

  const tabs = [
    { id: 'home', label: 'Bosh', icon: <Home size={22} /> },
    { id: 'homework', label: 'Vazifalar', icon: <BookOpenCheck size={22} />, badge: pendingHomework },
    { id: 'shop', label: 'Do‘kon', icon: <ShoppingBag size={22} /> },
    { id: 'profile', label: 'Profil', icon: <CircleUserRound size={22} /> },
  ];

  return <main className={`m-app st-mobile st-v-${view}`}>
    {error && <Notice tone="error">{error}</Notice>}

    {view === 'home' && <div className="m-stage st-home" key="home">
      <header className="st-hero">
        <div className="st-hero-top">
          <span>{todayLabel()}</span>
          <button type="button" className="m-coins" onClick={() => goTab('shop')} aria-label={`${coins} coin. Do‘konni ochish`}><Coins size={16} />{coins}</button>
        </div>
        <h1>Salom, {firstName || 'o‘quvchi'}</h1>
        {dashboard && <div className="st-strip">
          <div><b>{recentAverage != null ? recentAverage.toFixed(1) : '—'}</b><small>O‘rtacha baho</small></div>
          <div><b>{myRank >= 0 ? `${myRank + 1}-o‘rin` : '—'}</b><small>{dashboard.leaderboard.length ? `sinfda ${dashboard.leaderboard.length} dan` : 'sinfda'}</small></div>
          <div><b><Flame size={18} />{streakCount}</b><small>kun ketma-ket</small></div>
        </div>}
      </header>
      {loading && !dashboard ? <Loading /> : dashboard && <>
        {firstTodo ? <button type="button" className="st-next" onClick={() => startHomework(firstTodo)}>
          <span className="m-ico is-lg"><BookOpenCheck size={22} /></span>
          <span className="m-card-body"><small>{firstTodo.submissionStatus === 'rejected' ? 'Qayta topshiring' : todoHomework.length > 1 ? `Uyga vazifa · yana ${todoHomework.length - 1} ta` : 'Uyga vazifa'}</small><b>{firstTodo.topic}</b></span>
          <span className="st-go">Topshirish</span>
        </button> : nextLesson ? <button type="button" className="st-next" onClick={() => goTab('homework')}>
          <span className="m-ico is-lg"><Clock size={22} /></span>
          <span className="m-card-body"><small>Keyingi dars · {fmtDate(nextLesson.lessonDate)}</small><b>{nextLesson.topic}</b></span>
          <ChevronRight size={20} className="m-chev" />
        </button> : <div className="st-next is-done"><span className="m-ico is-lg"><Check size={22} /></span><span className="m-card-body"><small>Hammasi tayyor</small><b>Barcha vazifalar topshirilgan</b></span></div>}

        <Section title={todayGrades.length ? 'Bugungi baholar' : 'So‘nggi dars baholari'} aside={<span className="m-aside">{todayGrades.length ? 'Bugun' : latestDate ? fmtDate(latestDate) : ''}</span>}>
          {shownGrades.length ? <div className="st-grades">{shownGrades.map((grade, index) => <article key={`${grade.lessonDate}-${index}`}>
            <header>
              <span className="m-card-body"><b>{subjectOf(grade.groupName)}</b><small>{grade.topic}</small></span>
              <span className={`m-att-chip is-${grade.attendance === 'absent' ? 'absent' : grade.attendance === 'late' ? 'late' : 'present'}`}>{grade.attendance === 'absent' ? 'Kelmadi' : grade.attendance === 'late' ? 'Kechikdi' : 'Keldi'}</span>
            </header>
            <div className="m-g3">
              <GradeCell label="Xulq" value={grade.conductGrade} />
              <GradeCell label="Vazifa" value={grade.homeworkGrade} />
              <GradeCell label="Dars" value={grade.lessonGrade} />
            </div>
          </article>)}</div> : <p className="m-daysum">Hali baho qo‘yilmagan.</p>}
        </Section>

        {shop && shop.items.length > 0 && <button type="button" className="st-goal" onClick={() => goTab('shop')}>
          <span className="st-goal-top"><span className="m-ico"><Gift size={18} /></span><span className="m-card-body"><small>{goalItem ? 'Keyingi sovg‘a' : 'Sovg‘a olishga tayyor'}</small><b>{goalItem ? goalItem.title : `${affordable} ta sovg‘ani olish mumkin`}</b></span><ChevronRight size={18} className="m-chev" /></span>
          {goalItem && <><span className="st-bar"><i style={{ width: `${Math.min(100, Math.round((coins / goalItem.costCoins) * 100))}%` }} /></span>
          <small className="st-goal-note"><b>{goalItem.costCoins - coins} coin</b> qoldi · {coins} / {goalItem.costCoins}</small></>}
        </button>}
      </>}
    </div>}

    {view === 'homework' && <div className="m-stage" key="homework">
      <ScreenHeader eyebrow={pendingHomework ? `${pendingHomework} ta bajarilmagan` : 'Hammasi topshirilgan'} title="Vazifalar" />
      <div className="m-chips" role="tablist" aria-label="Vazifa filtri">
        {homeworkFilters.map((filter) => <button key={filter.id} type="button" role="tab" aria-selected={hwFilter === filter.id} className={hwFilter === filter.id ? 'is-on' : ''} onClick={() => setHwFilter(filter.id)}>{filter.label}<i>{filter.count}</i></button>)}
      </div>
      {loading && !homework.length ? <Loading /> : filteredHomework.length ? <ul className="m-cards">{filteredHomework.map((item) => {
        const meta = item.submissionStatus ? statusMeta[item.submissionStatus] : null;
        return <li key={item.lessonId}><button type="button" onClick={() => { setOpenHomework(item.lessonId); setAnswer(item.submissionAnswer ?? ''); setHwFile(item.submissionFileUrl ?? ''); haptic.tap(); }}>
          <span className="m-card-time"><b>{parseLocal(item.lessonDate).getDate()}</b><small>{monthShort(item.lessonDate)}</small></span>
          <span className="m-card-body"><b>{item.topic}</b><small>{item.homework || 'Uyga vazifa'}</small></span>
          <span className={`m-pill is-${meta?.tone ?? 'todo'}`}>{meta?.label ?? 'Topshirish'}</span>
        </button></li>;
      })}</ul> : <Empty title={homework.length ? 'Bu filtrda vazifa yo‘q' : 'Vazifalar yo‘q'} text="Yangi vazifa qo‘yilganda shu yerda ko‘rinadi." />}
    </div>}

    {view === 'shop' && <div className="m-stage" key="shop">
      <ScreenHeader eyebrow="Coinlaringizni sovg‘alarga almashtiring" title="Do‘kon" />
      {loading && !shop ? <Loading /> : shop && <>
        <div className="m-wallet"><span className="m-ico is-lg"><Coins size={22} /></span><span><small>Balans</small><b>{shop.coins}</b></span><em>coin</em></div>
        <Section title="Sovg‘alar">
          <ul className="m-shoplist">{shop.items.map((item) => {
            const afford = shop.coins >= item.costCoins;
            return <li key={item.id}>
              <span className="m-ico is-lg">{giftIcon(item.title)}</span>
              <span className="m-card-body"><b>{item.title}</b><small>{item.description}</small></span>
              <button type="button" className={`m-buy ${afford ? '' : 'is-off'}`} disabled={buying !== null || !afford} onClick={() => void handleBuy(item.id)}>
                {buying === item.id ? '…' : <><Coins size={14} />{item.costCoins}</>}
              </button>
            </li>;
          })}</ul>
        </Section>
        {shop.purchases.length > 0 && <Section title="Xaridlar tarixi">
          <ul className="m-menu m-plain">{shop.purchases.map((purchase) => <li key={purchase.id}>
            <span className="m-menu-t">{purchase.title}</span><span className="m-menu-v">{fmtDate(purchase.createdAt.slice(0, 10))} · −{purchase.costCoins}</span>
          </li>)}</ul>
        </Section>}
      </>}
    </div>}

    {view === 'profile' && <div className="m-stage m-profile" key="profile">
      {loading && !profile ? <Loading /> : profile && <>
        <header className="m-me"><span className="m-me-avatar">{initials}</span><h1>{profile.fullName}</h1><p>{profile.groupName}</p></header>
        <div className="m-tiles is-3">
          <div className="m-tile"><small>O‘rtacha</small><b>{profile.averageGrade != null ? profile.averageGrade : '—'}</b></div>
          <div className="m-tile"><small>Ketma-ket</small><b>{profile.streak}<i>kun</i></b></div>
          <div className="m-tile"><small>Coin</small><b>{profile.coins}</b></div>
        </div>
        {rankList.length > 0 && <Section title="Sinf reytingi">
          <ul className="m-menu m-rank">{rankList.map((member, index) => <li key={member.fullName} className={member.fullName === profile.fullName ? 'is-me' : ''}>
            <span className="m-pos">{index + 1}</span><span className="m-menu-t">{member.fullName}</span><span className="m-menu-v">{member.averageGrade ?? '—'}</span>
          </li>)}</ul>
        </Section>}
        <Section title="Yutuqlar" aside={<span className="m-aside">{unlockedBadges} / 4</span>}>
          <ul className="m-menu">
            <Badge icon={<Flame size={18} />} label="Ketma-ket" desc={`${profile.streak} kun`} active={profile.streak >= 3} />
            <Badge icon={<Star size={18} />} label="A‘lo o‘quvchi" desc="O‘rtacha 4.5 va yuqori" active={(profile.averageGrade ?? 0) >= 4.5} />
            <Badge icon={<Coins size={18} />} label="To‘plovchi" desc="100 va undan ko‘p coin" active={profile.coins >= 100} />
            <Badge icon={<Check size={18} />} label="Faol" desc="Vazifa topshirgan" active={homework.some((h) => h.submissionStatus === 'approved')} />
          </ul>
        </Section>
        <ul className="m-menu m-gapped">
          {profile.schoolName && <li><span className="m-menu-t">Maktab</span><span className="m-menu-v">{profile.schoolName}</span></li>}
          {profile.filialName && <li><span className="m-menu-t">Filial</span><span className="m-menu-v">{profile.filialName}</span></li>}
          {profile.grade && <li><span className="m-menu-t">Sinf</span><span className="m-menu-v">{profile.grade}</span></li>}
        </ul>
        <ul className="m-menu m-gapped"><li><button type="button" className="is-danger" onClick={() => { if (window.confirm('Hisobdan chiqasizmi?')) signOut(); }}><LogOut size={18} /> Hisobdan chiqish</button></li></ul>
      </>}
    </div>}

    {notice && <div className="m-toast is-low" role="status">{notice}</div>}

    {openItem && <Sheet title={openItem.topic} subtitle={fmtDate(openItem.lessonDate)} onClose={() => setOpenHomework(null)}
      footer={(openItem.submissionStatus === null || openItem.submissionStatus === 'rejected') ? <button type="submit" form="hw-form" className="m-btn is-block" disabled={submitting || hwFileBusy}>{submitting ? 'Yuborilmoqda…' : <><Send size={16} /> Yuborish</>}</button> : undefined}>
      <p className="m-hw-text">{openItem.homework || 'Vazifa matni yo‘q.'}</p>
      {openItem.materialUrl && <a className="m-hw-link" href={assetUrl(openItem.materialUrl)} target="_blank" rel="noreferrer"><BookOpen size={16} /> {openItem.materialName || 'Dars materiali'} (PDF)</a>}
      {openItem.submissionStatus === 'approved' && <Notice tone="success">O‘qituvchi tasdiqladi{openItem.reviewNote ? ` · ${openItem.reviewNote}` : ''}</Notice>}
      {openItem.submissionStatus === 'pending' && <Notice><Clock size={14} /> Ko‘rib chiqilmoqda</Notice>}
      {openItem.submissionStatus === 'rejected' && openItem.reviewNote && <Notice tone="error">{openItem.reviewNote}</Notice>}
      {(openItem.submissionStatus === null || openItem.submissionStatus === 'rejected') && <form id="hw-form" className="m-hw-form" onSubmit={(event) => { event.preventDefault(); void handleSubmit(openItem.lessonId); }}>
        <textarea className="m-field" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Javobingizni shu yerga yozing…" rows={5} aria-label="Javob" />
        <label className="m-file"><Paperclip size={18} /><span>{hwFileBusy ? 'Yuklanmoqda…' : hwFile ? 'Fayl biriktirildi ✓ (almashtirish)' : 'Rasm yoki PDF biriktirish'}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={hwFileBusy} onChange={(event) => {
            const file = event.target.files?.[0]; event.target.value = '';
            if (!file) return;
            setHwFileBusy(true); setError('');
            uploadStudentFile(file).then(setHwFile).catch((cause) => setError(cause instanceof Error ? cause.message : 'Faylni yuklab bo‘lmadi.')).finally(() => setHwFileBusy(false));
          }} />
        </label>
      </form>}
    </Sheet>}

    <TabBar tabs={tabs} active={activeTab} onChange={(id) => goTab(id as TabView)} />
  </main>;
}

function GradeCell({ label, value }: { label: string; value: number | null }) {
  return <div className={`m-gcell ${value ? `g${value}` : 'is-none'}`}><small>{label}</small><b>{value ?? '—'}</b></div>;
}

function Badge({ icon, label, desc, active }: { icon: ReactNode; label: string; desc: string; active: boolean }) {
  return <li className={active ? '' : 'is-locked'}>
    <span className="m-ico">{icon}</span><span className="m-card-body"><b>{label}</b><small>{desc}</small></span>
    <span className="m-state">{active ? <Check size={16} /> : <Lock size={15} />}</span>
  </li>;
}
