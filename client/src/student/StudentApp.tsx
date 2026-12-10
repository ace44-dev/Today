import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { markSignedOut } from '../telegram/telegramApi';
import { assetUrl } from '../services/siteApi';
import {
  BookOpen, BookOpenCheck, Check, ChevronRight, CircleUserRound, Clock, Coins, Flame, Gift, Home, LogOut,
  ArrowUpDown, Bell, CalendarCheck, Heart, KeyRound, Phone, UserRound, History, Paperclip, Search, Send, ShoppingBag, Sparkles, Star, Ticket, Trophy,
} from 'lucide-react';
import { ConfirmSheet, Empty, Loading, Notice, ScreenHeader, Section, Sheet, TabBar } from '../telegram/mobile/ui';
import { homeworkKind, subjectInfo } from './subjects';
import { haptic, telegram, useTelegramChrome } from '../telegram/mobile/telegramChrome';
import '../telegram/telegram-teacher.css';
import {
  buyShopItem, changeStudentPassword, getStudentDashboard, getStudentHomework, getStudentMe, getStudentAccount, getStudentShop, getStudentUser, isStudentLoggedIn,
  logoutStudent, setStudentNotifications, submitHomework, unlinkStudentTelegram, uploadStudentFile,
  type HomeworkItem, type StudentAccount, type ShopData, type ShopItem, type StudentDashboard, type StudentProfile, type StudentUser,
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
const som = (value: number) => `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`;
const fmtDate = (value: string) => `${parseLocal(value).getDate()} ${monthNames[parseLocal(value).getMonth()]}`;
const todayLabel = () => {
  const now = new Date();
  const day = weekdaysFull[now.getDay()];
  return `${day.charAt(0).toUpperCase()}${day.slice(1)}, ${now.getDate()}-${monthFull[now.getMonth()]}`;
};
const weekLabels = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
const weekdaysShort = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Juma', 'Shan'];
const relLabel = (value: string, today: string) => {
  const diff = Math.round((parseLocal(value).getTime() - parseLocal(today).getTime()) / 86_400_000);
  if (diff === 0) return 'Bugun';
  if (diff === 1) return 'Ertaga';
  return `${weekdaysShort[parseLocal(value).getDay()]}, ${fmtDate(value)}`;
};
const todayIso = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const statusMeta: Record<string, { label: string; tone: string }> = {
  pending: { label: 'Tekshirilmoqda', tone: 'wait' },
  approved: { label: 'Tasdiqlangan', tone: 'ok' },
  rejected: { label: 'Qaytarilgan', tone: 'bad' },
};

/** Shaffof 3D rasm (`public/student/<nom>.webp`). Fayl bo'lmasa yashirinadi yoki `fallback` ko'rsatiladi. */
function Art({ name, className = '', fallback = null }: { name: string; className?: string; fallback?: ReactNode }) {
  const [ok, setOk] = useState(true);
  if (!ok) return <>{fallback}</>;
  return <img className={`st-art ${className}`} src={`/student/${name}.webp`} alt="" draggable={false} onError={() => setOk(false)} />;
}

/** Tovar rasmi; yo‘q bo‘lsa yumshoq fonda 3D sovg‘a. */
function GiftThumb({ item, className = '' }: { item: ShopItem; className?: string }) {
  const [broken, setBroken] = useState(false);
  return <span className={`st-thumb is-t${item.id % 4} ${className}`}>
    {item.imageUrl && !broken
      ? <img src={assetUrl(item.imageUrl)} alt="" draggable={false} onError={() => setBroken(true)} />
      : <Art name="gift" className="is-fill" fallback={<Gift size={28} />} />}
  </span>;
}

function giftTheme(title: string) {
  const t = title.toLowerCase();
  if (t.includes('dars')) return { Icon: Ticket, color: '#5a6cf0' };
  if (t.includes('kitob')) return { Icon: BookOpen, color: '#d4832a' };
  if (t.includes('belgi')) return { Icon: Sparkles, color: '#8a5cf0' };
  return { Icon: Gift, color: '#d9548a' };
}

export default function StudentApp() {
  const [view, setView] = useState<View>(() => (isStudentLoggedIn() ? 'home' : 'login'));
  const [loading, setLoading] = useState(false);
  const [confirmOut, setConfirmOut] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmBuy, setConfirmBuy] = useState<ShopItem | null>(null);
  const [product, setProduct] = useState<ShopItem | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showRank, setShowRank] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [pwdOld, setPwdOld] = useState('');
  const [pwdNew, setPwdNew] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdError, setPwdError] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [shopQuery, setShopQuery] = useState('');
  const [shopCategory, setShopCategory] = useState('');
  const [shopSort, setShopSort] = useState<'default' | 'cheap' | 'pricey'>('default');
  const [favOnly, setFavOnly] = useState(false);
  const [favorites, setFavorites] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem('today_student_favs') ?? '[]') as number[]; } catch { return []; } });
  const [user, setUser] = useState<StudentUser | null>(getStudentUser());
  const [dashboard, setDashboard] = useState<StudentDashboard | null>(null);
  const [homework, setHomework] = useState<HomeworkItem[]>([]);
  const [shop, setShop] = useState<ShopData | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [account, setAccount] = useState<StudentAccount | null>(null);
  const [openHomework, setOpenHomework] = useState<number | null>(null);
  const [answer, setAnswer] = useState('');
  const [hwFile, setHwFile] = useState('');
  const [hwFileBusy, setHwFileBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [buying, setBuying] = useState<number | null>(null);
  const [hwFilter, setHwFilter] = useState<HomeworkFilter>('all');
  useTelegramChrome('#f4f5f8');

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
      const [hw, acc] = await Promise.all([getStudentHomework().catch(() => null), getStudentAccount().catch(() => null)]);
      if (hw) setHomework(hw.homework);
      if (acc) setAccount(acc);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Profil yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (isStudentLoggedIn()) {
      setView('home'); setUser(getStudentUser());
      void loadDashboard();
    }
  }, [loadDashboard]);

  function signOut() {
    void unlinkStudentTelegram(); // token hali o'chmagan: bot xabarlari shu qurilmaga kelmasin
    logoutStudent(); markSignedOut(); setConfirmOut(false); setView('login'); setUser(null); setDashboard(null); setHomework([]); setShop(null); setProfile(null); setAccount(null);
    setError(''); setNotice(''); setAnswer('');
  }

  async function toggleNotifications() {
    if (!profile || notifyBusy) return;
    const next = !profile.notifyEnabled;
    setNotifyBusy(true); setProfile({ ...profile, notifyEnabled: next });
    try { await setStudentNotifications(next); haptic.tap(); }
    catch (cause) { setProfile((current) => (current ? { ...current, notifyEnabled: !next } : current)); setError(cause instanceof Error ? cause.message : 'Saqlab bo‘lmadi.'); }
    finally { setNotifyBusy(false); }
  }

  function closePassword() { setShowPwd(false); setPwdOld(''); setPwdNew(''); setPwdError(''); }

  async function savePassword() {
    if (pwdNew.length < 6) { setPwdError('Yangi parol kamida 6 belgidan iborat bo‘lsin.'); return; }
    if (pwdNew === pwdOld) { setPwdError('Yangi parol eskisidan farq qilsin.'); return; }
    setPwdBusy(true); setPwdError('');
    try {
      await changeStudentPassword(pwdOld, pwdNew);
      closePassword(); setNotice('Parol o‘zgartirildi.'); haptic.success();
    } catch (cause) { setPwdError(cause instanceof Error ? cause.message : 'Parolni o‘zgartirib bo‘lmadi.'); }
    finally { setPwdBusy(false); }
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

  function toggleFav(id: number) {
    haptic.tap();
    setFavorites((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      try { localStorage.setItem('today_student_favs', JSON.stringify(next)); } catch { /* xotira to‘la bo‘lsa e’tibor bermaymiz */ }
      return next;
    });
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
  const filteredHomework = homework.filter((item) => {
    if (hwFilter === 'open') return !item.submissionStatus || item.submissionStatus === 'rejected';
    if (hwFilter === 'pending') return item.submissionStatus === 'pending';
    if (hwFilter === 'approved') return item.submissionStatus === 'approved';
    return true;
  });
  const statusRank = (item: HomeworkItem) => (!item.submissionStatus || item.submissionStatus === 'rejected' ? 0 : item.submissionStatus === 'pending' ? 1 : 2);
  const sortedHomework = [...filteredHomework].sort((a, b) => statusRank(a) - statusRank(b) || b.lessonDate.localeCompare(a.lessonDate));
  const homeworkFilters: Array<{ id: HomeworkFilter; label: string; count: number }> = [
    { id: 'all', label: 'Barchasi', count: homework.length },
    { id: 'open', label: 'Bajarilmagan', count: pendingHomework },
    { id: 'pending', label: 'Tekshirilmoqda', count: waitingHomework },
    { id: 'approved', label: 'Tasdiqlangan', count: approvedHomework },
  ];
  const allGrades = dashboard?.recentGrades ?? [];
  const todayGrades = allGrades.filter((grade) => grade.lessonDate === todayIso());
  const latestDate = allGrades[0]?.lessonDate;
  const shownGrades = todayGrades.length ? todayGrades : allGrades.filter((grade) => grade.lessonDate === latestDate);
  const todoHomework = homework.filter((item) => !item.submissionStatus || item.submissionStatus === 'rejected').sort((a, b) => b.lessonDate.localeCompare(a.lessonDate));
  const firstTodo = todoHomework[0];
  const myRank = dashboard ? dashboard.leaderboard.findIndex((entry) => entry.fullName === dashboard.student.fullName) : -1;
  const goalItem = shop ? ([...shop.items].sort((a, b) => a.costCoins - b.costCoins).find((item) => item.costCoins > coins) ?? null) : null;
  const categories = shop ? [...new Set(shop.items.map((item) => item.category).filter(Boolean))] : [];
  const visibleGifts = shop ? shop.items
    .filter((item) => (!shopCategory || item.category === shopCategory) && (!favOnly || favorites.includes(item.id)) && item.title.toLowerCase().includes(shopQuery.trim().toLowerCase()))
    .sort((a, b) => (shopSort === 'cheap' ? a.costCoins - b.costCoins : shopSort === 'pricey' ? b.costCoins - a.costCoins : 0)) : [];
  const nextGift = shop ? ([...shop.items].filter((item) => item.stock !== 0).sort((a, b) => a.costCoins - b.costCoins).find((item) => item.costCoins > shop.coins) ?? null) : null;
  const affordable = shop ? shop.items.filter((item) => item.costCoins <= coins).length : 0;
  const rankList = profile?.leaderboard ?? [];
  const profileSubject = subjectInfo(profile?.groupName);
  const attendancePercent = profile && profile.attendance.total > 0 ? Math.round(((profile.attendance.present + profile.attendance.late) / profile.attendance.total) * 100) : null;
  const submittedHomework = homework.filter((item) => item.submissionStatus === 'pending' || item.submissionStatus === 'approved').length;
  const schedule = [...(profile?.schedule ?? [])].sort((a, b) => a.day_of_week - b.day_of_week || a.start_time.localeCompare(b.start_time));
  const todayWeekday = (new Date().getDay() + 6) % 7 + 1;
  const nextSlot = (() => {
    if (!schedule.length) return null;
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    for (let offset = 0; offset <= 7; offset += 1) {
      const day = (todayWeekday - 1 + offset) % 7 + 1;
      const slot = schedule.find((item) => item.day_of_week === day && (offset > 0 || Number(item.end_time.slice(0, 2)) * 60 + Number(item.end_time.slice(3, 5)) > minutes));
      if (slot) return { slot, offset };
    }
    return null;
  })();
  function startHomework(item: HomeworkItem) {
    setView('homework'); setError(''); setNotice('');
    window.scrollTo({ top: 0, behavior: 'auto' });
    setOpenHomework(item.lessonId); setAnswer(item.submissionAnswer ?? ''); setHwFile(item.submissionFileUrl ?? '');
  }
  const openItem = homework.find((item) => item.lessonId === openHomework) ?? null;
  const openSubject = subjectInfo(openItem?.groupName);
  const openKind = homeworkKind(openItem?.homework ?? '', Boolean(openItem?.materialUrl));

  useEffect(() => {
    const color = '#f4f5f8';
    try { telegram()?.setHeaderColor?.(color); telegram()?.setBackgroundColor?.(view === 'home' ? '#f4f5f8' : color); } catch { /* eski Telegram */ }
  }, [view]);
  useEffect(() => {
    const previous = document.body.style.background;
    document.body.style.background = '#f4f5f8';
    return () => { document.body.style.background = previous; };
  }, []);
  useEffect(() => { if (!notice) return; const timer = window.setTimeout(() => setNotice(''), 3200); return () => window.clearTimeout(timer); }, [notice]);

  if (view === 'login') return <Navigate to="/telegram" replace />;

  const tabs = [
    { id: 'home', label: 'Bosh', icon: <Home size={22} /> },
    { id: 'homework', label: 'Vazifalar', icon: <BookOpenCheck size={22} />, badge: pendingHomework },
    { id: 'shop', label: 'Do‘kon', icon: <ShoppingBag size={22} /> },
    { id: 'profile', label: 'Profil', icon: <CircleUserRound size={22} /> },
  ];

  return <main className={`m-app st-mobile st-v-${view}`}>
    {error && <Notice tone="error">{error}</Notice>}

    {view === 'home' && <div className="m-stage st-home" key="home">
      <header className="st-top">
        <button type="button" className="st-avatar" onClick={() => goTab('profile')} aria-label="Profilni ochish">{initials}</button>
        <span className="st-hello"><small>{todayLabel()}</small><b>Salom, {firstName || 'o‘quvchi'}</b></span>
        <button type="button" className="m-coins" onClick={() => goTab('shop')} aria-label={`${coins} coin. Do‘konni ochish`}><Coins size={16} />{coins}</button>
      </header>
      {loading && !dashboard ? <Loading /> : dashboard && <>
        <div className="st-bento">
          <section className="st-tile is-mint st-cal" aria-label="Yaqin darslar">
            <div className="st-cal-day"><b>{new Date().getDate()}</b><small>{weekdaysFull[new Date().getDay()].replace(/^./, (c) => c.toUpperCase())}<br />{monthFull[new Date().getMonth()]}</small></div>
            <ul className="st-cal-list">
              {dashboard.upcomingLessons.slice(0, 2).map((lesson, index) => <li key={lesson.id} className={index ? 'is-b' : ''}><b>{lesson.topic}</b><small>{relLabel(lesson.lessonDate, todayIso())}{lesson.hasHomework ? ' · uyga vazifa bor' : ''}</small></li>)}
              {!dashboard.upcomingLessons.length && <li className="is-empty"><Art name="lessons" className="is-mini" /><span><b>Yaqin darslar yo‘q</b><small>Yangi dars qo‘shilganda shu yerda chiqadi</small></span></li>}
            </ul>
          </section>

          <button type="button" className="st-tile is-peach" onClick={() => (firstTodo ? startHomework(firstTodo) : goTab('homework'))}>
            <span className="st-tile-head">
              <Art name={todoHomework.length ? 'homework' : 'done'} className="is-tile" fallback={<span className="st-tile-ok"><Check size={22} /></span>} />
              <span className="st-tile-label">{todoHomework.length ? 'Uyga vazifa' : 'Vazifalar'}</span>
            </span>
            {todoHomework.length ? <>
              <span className="st-tile-num"><b>{todoHomework.length}</b><small>ta qoldi</small></span>
              <span className="st-tile-note">{firstTodo.submissionStatus === 'rejected' ? 'Qayta topshiring: ' : ''}{firstTodo.topic}</span>
              <span className="st-pill-btn">Topshirish</span>
            </> : <>
              <span className="st-tile-num"><b className="is-text">Hammasi tayyor</b></span>
              <span className="st-tile-note">Barcha uyga vazifalar topshirilgan. Barakalla!</span>
            </>}
          </button>

          <button type="button" className="st-tile is-sky" onClick={() => goTab('profile')}>
            <span className="st-tile-head">
              <Art name="grade" className="is-tile" />
              <span className="st-tile-label">O‘rtacha baho</span>
            </span>
            <span className="st-tile-num"><b>{recentAverage != null ? recentAverage.toFixed(1) : '—'}</b><small>/ 5</small></span>
            <span className="st-sky-meta">
              <span><Trophy size={15} /> {myRank >= 0 ? `Guruhda ${myRank + 1}-o‘rin` : 'Reyting yo‘q'}</span>
              <span><Flame size={15} /> {streakCount} kun ketma-ket</span>
            </span>
          </button>
        </div>

        <Section title={todayGrades.length ? 'Bugungi baholar' : 'So‘nggi dars baholari'} aside={<span className="m-aside">{todayGrades.length ? 'Bugun' : latestDate ? fmtDate(latestDate) : ''}</span>}>
          {shownGrades.length ? <div className="st-grades">{shownGrades.map((grade, index) => <article key={`${grade.lessonDate}-${index}`}>
            <header>
              <GradeHead groupName={grade.groupName} topic={grade.topic} />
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
          <span className="st-goal-top"><Art name="gift" className="is-gift" fallback={<span className="m-ico"><Gift size={18} /></span>} /><span className="m-card-body"><small>{goalItem ? 'Keyingi sovg‘a' : 'Sovg‘a olishga tayyor'}</small><b>{goalItem ? goalItem.title : `${affordable} ta sovg‘ani olish mumkin`}</b></span><ChevronRight size={18} className="m-chev" /></span>
          {goalItem && <><span className="st-seg" aria-hidden>{Array.from({ length: 20 }, (_, index) => <i key={index} style={{ '--k': index } as React.CSSProperties} className={index < Math.round((Math.min(coins, goalItem.costCoins) / goalItem.costCoins) * 20) ? 'is-on' : ''} />)}</span>
          <small className="st-goal-note"><b>{goalItem.costCoins - coins} coin</b> qoldi · {coins} / {goalItem.costCoins}</small></>}
        </button>}
      </>}
    </div>}

    {view === 'homework' && <div className="m-stage" key="homework">
      <ScreenHeader eyebrow={pendingHomework ? `${pendingHomework} ta bajarilmagan` : 'Hammasi topshirilgan'} title="Vazifalar" />
      <div className="m-chips" role="tablist" aria-label="Vazifa filtri">
        {homeworkFilters.map((filter) => <button key={filter.id} type="button" role="tab" aria-selected={hwFilter === filter.id} className={hwFilter === filter.id ? 'is-on' : ''} onClick={() => setHwFilter(filter.id)}>{filter.label}<i>{filter.count}</i></button>)}
      </div>
      {loading && !homework.length ? <Loading /> : filteredHomework.length ? <ul className="st-hwlist">{sortedHomework.map((item) => {
        const meta = item.submissionStatus ? statusMeta[item.submissionStatus] : null;
        const subject = subjectInfo(item.groupName);
        const kind = homeworkKind(item.homework, Boolean(item.materialUrl));
        return <li key={item.lessonId}><button type="button" style={{ '--sj': subject.color } as React.CSSProperties} onClick={() => { setOpenHomework(item.lessonId); setAnswer(item.submissionAnswer ?? ''); setHwFile(item.submissionFileUrl ?? ''); haptic.tap(); }}>
          <span className="st-hw-ico"><subject.Icon size={22} strokeWidth={2} /></span>
          <span className="st-hw-body">
            <small className="st-hw-meta">{subject.label}<i /><kind.Icon size={13} />{kind.label}</small>
            <b>{item.topic}</b>
            <span className="st-hw-text">{item.homework || 'Uyga vazifa'}</span>
            <span className="st-hw-foot"><span className={`m-pill is-${meta?.tone ?? 'todo'}`}>{meta?.label ?? 'Topshirish'}</span><small>{fmtDate(item.lessonDate)}</small></span>
          </span>
        </button></li>;
      })}</ul> : <Empty title={homework.length ? 'Bu filtrda vazifa yo‘q' : 'Vazifalar yo‘q'} text="Yangi vazifa qo‘yilganda shu yerda ko‘rinadi." />}
    </div>}

    {view === 'shop' && <div className="m-stage st-shop" key="shop">
      <ScreenHeader eyebrow="Coin yig‘ing — sovg‘aga almashtiring" title="Do‘kon" aside={shop && shop.purchases.length > 0 ? <button type="button" className="st-round" aria-label="Xaridlar tarixi" onClick={() => setShowHistory(true)}><History size={20} /></button> : undefined} />
      {loading && !shop ? <Loading /> : shop && <>
        <section className="st-wallet">
          <div className="st-wallet-row">
            <span className="st-wallet-sum"><small>Balans</small><span className="st-wallet-num"><b>{shop.coins}</b><em>coin</em></span></span>
            {nextGift ? <span className="st-wallet-next"><GiftThumb item={nextGift} className="is-mini" /><span><b>{nextGift.title}</b><small>{nextGift.costCoins} coin</small></span></span> : <Art name="gift" className="is-wallet" fallback={<span className="m-ico is-lg"><Coins size={22} /></span>} />}
          </div>
          {nextGift ? <>
            <span className="st-seg" aria-hidden>{Array.from({ length: 20 }, (_, index) => <i key={index} style={{ '--k': index } as React.CSSProperties} className={index < Math.round((Math.min(shop.coins, nextGift.costCoins) / nextGift.costCoins) * 20) ? 'is-on' : ''} />)}</span>
            <small className="st-goal-note"><b>Yana {nextGift.costCoins - shop.coins} coin</b> — keyingi sovg‘a</small>
          </> : shop.items.length > 0 && <small className="st-goal-note">Hamma sovg‘ani olish mumkin</small>}
        </section>

        {shop.items.length > 5 && <label className="st-search"><Search size={18} /><input type="search" value={shopQuery} onChange={(event) => setShopQuery(event.target.value)} placeholder="Sovg‘ani qidiring…" aria-label="Qidirish" /></label>}
        {categories.length > 1 && <div className="m-chips" role="tablist" aria-label="Toifalar">
          <button type="button" role="tab" aria-selected={!shopCategory} className={!shopCategory ? 'is-on' : ''} onClick={() => setShopCategory('')}>Barchasi<i>{shop.items.length}</i></button>
          {categories.map((category) => <button key={category} type="button" role="tab" aria-selected={shopCategory === category} className={shopCategory === category ? 'is-on' : ''} onClick={() => setShopCategory(category)}>{category}<i>{shop.items.filter((item) => item.category === category).length}</i></button>)}
        </div>}
        {shop.items.length > 1 && <div className="st-shopbar">
          <span>{visibleGifts.length} ta sovg‘a</span>
          <span className="st-shopbar-tools">
            <button type="button" className={favOnly ? 'is-on' : ''} aria-pressed={favOnly} aria-label="Faqat sevimlilar" onClick={() => { haptic.tap(); setFavOnly((value) => !value); }}><Heart size={19} fill={favOnly ? 'currentColor' : 'none'} /></button>
            <button type="button" className={shopSort !== 'default' ? 'is-on' : ''} aria-label="Narx bo‘yicha saralash" onClick={() => { haptic.tap(); setShopSort((value) => (value === 'default' ? 'cheap' : value === 'cheap' ? 'pricey' : 'default')); }}><ArrowUpDown size={19} />{shopSort !== 'default' && <i>{shopSort === 'cheap' ? 'Arzon' : 'Qimmat'}</i>}</button>
          </span>
        </div>}

        {visibleGifts.length ? <ul className="st-shoplist">{visibleGifts.map((item, index) => {
          const soldOut = item.stock !== null && item.stock <= 0;
          const afford = shop.coins >= item.costCoins;
          return <li key={item.id} style={{ '--i': index } as React.CSSProperties}>
            <button type="button" className="st-pcard" onClick={() => { haptic.tap(); setProduct(item); }}>
              <GiftThumb item={item} />
              {soldOut && <span className="st-sold">Tugagan</span>}
              <b>{item.title}</b>
              <span className="st-pcard-row"><span className={`st-shop-price ${afford && !soldOut ? '' : 'is-off'}`}><Coins size={15} />{item.costCoins}</span>{item.stock !== null && !soldOut && <small>{item.stock} dona</small>}</span>
            </button>
            <button type="button" className={`st-heart ${favorites.includes(item.id) ? 'is-on' : ''}`} aria-label={favorites.includes(item.id) ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'} aria-pressed={favorites.includes(item.id)} onClick={() => toggleFav(item.id)}><Heart size={18} fill={favorites.includes(item.id) ? 'currentColor' : 'none'} /></button>
          </li>;
        })}</ul> : <Empty title={shop.items.length ? 'Hech narsa topilmadi' : 'Sovg‘alar hali yo‘q'} text={shop.items.length ? 'Qidiruv yoki filtrni o‘zgartirib ko‘ring.' : 'Yangi sovg‘alar qo‘shilganda shu yerda ko‘rinadi.'} />}
      </>}
    </div>}

    {view === 'profile' && <div className="m-stage st-profile" key="profile">
      {loading && !profile ? <Loading /> : profile && <>
        <section className="st-me" style={{ '--sj': profileSubject.color } as React.CSSProperties}>
          <div className="st-me-top">
            <span className="st-me-avatar">{initials}</span>
            <span className="st-me-body">
              <b>{profile.fullName}</b>
              <span className="st-me-chip"><profileSubject.Icon size={14} />{profileSubject.label}</span>
              {(profile.schoolName || profile.filialName) && <small>{[profile.schoolName, profile.filialName].filter(Boolean).join(' · ')}</small>}
            </span>
          </div>
          {profile.teacherName && <div className="st-me-teacher">
            <span className="st-info-ico"><UserRound size={18} /></span>
            <span className="st-info-body"><small>O‘qituvchi</small><b>{profile.teacherName}</b></span>
            {profile.teacherPhone && <a className="st-info-act" href={`tel:${profile.teacherPhone.replace(/[^+\d]/g, '')}`} aria-label="O‘qituvchiga qo‘ng‘iroq qilish"><Phone size={17} /></a>}
          </div>}
        </section>

        <div className="st-stats">
          <div className="st-stat is-sky"><Star size={18} /><b>{profile.averageGrade != null ? profile.averageGrade : '—'}</b><small>O‘rtacha baho</small></div>
          <button type="button" className="st-stat is-peach" onClick={() => { haptic.tap(); setShowRank(true); }} disabled={!rankList.length}>
            <Trophy size={18} /><b>{profile.rank ? profile.rank.place : '—'}{profile.rank && <i>/ {profile.rank.size}</i>}</b><small>Guruhdagi o‘rin</small>{rankList.length > 0 && <ChevronRight size={16} className="st-stat-go" />}
          </button>
          <div className="st-stat is-mint"><CalendarCheck size={18} /><b>{attendancePercent != null ? `${attendancePercent}%` : '—'}</b><small>Davomat</small></div>
        </div>

        {schedule.length > 0 && <Section title="Dars jadvali">
          <div className="st-week" role="list">{weekLabels.map((label, index) => {
            const day = index + 1;
            const slot = schedule.find((item) => item.day_of_week === day);
            return <span key={label} role="listitem" className={`st-day ${slot ? 'has-lesson' : ''} ${day === todayWeekday ? 'is-today' : ''}`} aria-label={`${weekdaysFull[day % 7]}${slot ? `, ${slot.start_time.slice(0, 5)}` : ', dars yo‘q'}`}>
              <small>{label}</small>
              <b>{slot ? slot.start_time.slice(0, 5) : '—'}</b>
            </span>;
          })}</div>
          {nextSlot && <p className="st-week-note">Keyingi dars: <b>{nextSlot.offset === 0 ? 'bugun' : nextSlot.offset === 1 ? 'ertaga' : weekdaysFull[nextSlot.slot.day_of_week % 7]}, {nextSlot.slot.start_time.slice(0, 5)} – {nextSlot.slot.end_time.slice(0, 5)}</b></p>}
        </Section>}

        <Section title="Faollik">
          <div className="st-activity">
            <button type="button" className="st-act-row" onClick={() => goTab('homework')}>
              <span className="st-act-head"><b>Uyga vazifalar</b><small>{submittedHomework} / {homework.length} topshirilgan<ChevronRight size={15} /></small></span>
              <span className="st-bar" aria-hidden><i style={{ width: `${homework.length ? Math.round((submittedHomework / homework.length) * 100) : 0}%` }} /></span>
            </button>
            <div className="st-act-row">
              <span className="st-act-head"><b>Davomat</b><small>{profile.attendance.total} ta darsdan</small></span>
              <span className="st-att">
                <span className="is-ok"><b>{profile.attendance.present}</b>Keldi</span>
                <span className="is-late"><b>{profile.attendance.late}</b>Kechikdi</span>
                <span className="is-no"><b>{profile.attendance.absent}</b>Kelmadi</span>
              </span>
            </div>
          </div>
        </Section>

        {account?.linked && account.exams.length > 0 && <Section title="Imtihon natijalari">
          <ul className="st-hist is-sheet">{account.exams.map((exam) => <li key={`${exam.subject}-${exam.completedAt}`}>
            <span className="m-card-body"><b>{exam.subject}</b><small>{fmtDate(exam.completedAt.slice(0, 10))} · {exam.level}-daraja</small></span>
            <span className="st-hist-cost">{exam.score}/{exam.total}</span>
          </li>)}</ul>
          {account.cefr && <p className="st-week-note">CEFR {account.cefr.claimed}: <b>{account.cefr.confirmed ? 'tasdiqlangan' : 'tasdiqlanmagan'}</b></p>}
        </Section>}

        {account?.linked && account.finance && (account.payments.length > 0 || account.finance.monthly > 0) && <Section title="To‘lovlar">
          <div className="st-stats">
            <div className="st-stat is-sky"><b>{som(account.finance.monthly)}</b><small>Oylik to‘lov</small></div>
            <div className="st-stat is-mint"><b>{som(account.finance.paid)}</b><small>To‘langan</small></div>
            <div className={`st-stat ${account.finance.debt > 0 ? 'is-peach' : 'is-mint'}`}><b>{som(account.finance.debt)}</b><small>Qarz</small></div>
          </div>
          {account.payments.length > 0 && <ul className="st-hist is-sheet">{account.payments.slice(0, 6).map((payment) => <li key={payment.id}>
            <span className="m-card-body"><b>{payment.groupName ?? 'To‘lov'}</b><small>{fmtDate(payment.paidAt.slice(0, 10))}</small></span>
            <span className="st-hist-cost">{som(payment.amount)}</span>
          </li>)}</ul>}
        </Section>}

        <Section title="Sozlamalar">
          <div className="st-settings">
            {profile.telegramLinked && <button type="button" className="st-set-row" role="switch" aria-checked={profile.notifyEnabled} onClick={() => void toggleNotifications()}>
              <span className="st-set-ico is-bell"><Bell size={18} /></span>
              <span className="st-set-text"><b>Bildirishnomalar</b><small>Yangi vazifa, baho va dars eslatmasi</small></span>
              <span className={`st-switch ${profile.notifyEnabled ? 'is-on' : ''}`} aria-hidden><i /></span>
            </button>}
            <button type="button" className="st-set-row" onClick={() => { setShowPwd(true); setPwdError(''); }}>
              <span className="st-set-ico is-key"><KeyRound size={18} /></span>
              <span className="st-set-text"><b>Parolni o‘zgartirish</b><small>Kirish parolini yangilang</small></span>
              <ChevronRight size={18} className="st-set-go" />
            </button>
          </div>
        </Section>

        <button type="button" className="st-signout" onClick={() => setConfirmOut(true)}><LogOut size={18} /> Hisobdan chiqish</button>
      </>}
    </div>}

    {notice && <div className="m-toast is-low" role="status">{notice}</div>}

    {product && shop && <Sheet title={product.title} subtitle={product.category || undefined} onClose={() => setProduct(null)}
      footer={(() => {
        const soldOut = product.stock !== null && product.stock <= 0;
        const afford = shop.coins >= product.costCoins;
        return <button type="button" className="m-btn is-block" disabled={soldOut || !afford || buying !== null} onClick={() => { setConfirmBuy(product); setProduct(null); }}>
          {soldOut ? 'Tugagan' : afford ? <><Coins size={16} /> {product.costCoins} coin evaziga olish</> : `Yana ${product.costCoins - shop.coins} coin kerak`}
        </button>;
      })()}>
      <GiftThumb item={product} className="is-big" />
      <p className="m-hw-text">{product.description || 'Tavsif yo‘q.'}</p>
      <div className="st-prod-meta"><span><small>Narxi</small><b><Coins size={15} />{product.costCoins}</b></span><span><small>Balansingiz</small><b>{shop.coins}</b></span>{product.stock !== null && <span><small>Omborda</small><b>{product.stock} dona</b></span>}</div>
    </Sheet>}
    {showPwd && <Sheet title="Parolni o‘zgartirish" onClose={closePassword}
      footer={<button type="button" className="m-btn is-block" disabled={pwdBusy || !pwdOld || !pwdNew} onClick={() => void savePassword()}>{pwdBusy ? 'Saqlanmoqda…' : 'Saqlash'}</button>}>
      <div className="st-pwd">
        <label className="m-input"><span>Joriy parol</span><div><input type="password" autoComplete="current-password" value={pwdOld} onChange={(event) => setPwdOld(event.target.value)} /></div></label>
        <label className="m-input"><span>Yangi parol</span><div><input type="password" autoComplete="new-password" value={pwdNew} onChange={(event) => setPwdNew(event.target.value)} placeholder="Kamida 6 belgi" /></div></label>
        {pwdError && <Notice tone="error">{pwdError}</Notice>}
      </div>
    </Sheet>}
    {showRank && profile && <Sheet title="Guruh reytingi" subtitle="O‘rtacha baho bo‘yicha" onClose={() => setShowRank(false)}>
      <ul className="st-rank is-sheet">{rankList.map((member, index) => <li key={member.fullName} className={member.fullName === profile.fullName ? 'is-me' : ''}>
        <span className={`st-pos ${index < 3 ? `is-top${index + 1}` : ''}`}>{index + 1}</span><span className="st-rank-name">{member.fullName}{member.fullName === profile.fullName && <i>Siz</i>}</span><span className="st-rank-val">{member.averageGrade ?? '—'}</span>
      </li>)}</ul>
    </Sheet>}
    {showHistory && shop && <Sheet title="Xaridlar tarixi" onClose={() => setShowHistory(false)}>
      <ul className="st-hist is-sheet">{shop.purchases.map((purchase) => {
        const theme = giftTheme(purchase.title);
        return <li key={purchase.id} style={{ '--sj': theme.color } as React.CSSProperties}>
          <span className="st-hw-ico"><theme.Icon size={18} strokeWidth={2} /></span>
          <span className="m-card-body"><b>{purchase.title}</b><small>{fmtDate(purchase.createdAt.slice(0, 10))}</small></span>
          <span className="st-hist-cost">−{purchase.costCoins}</span>
        </li>;
      })}</ul>
    </Sheet>}
    {confirmBuy && <ConfirmSheet title={`${confirmBuy.title} olasizmi?`} text={`Hisobingizdan ${confirmBuy.costCoins} coin yechiladi. Qolgan balans: ${(shop?.coins ?? 0) - confirmBuy.costCoins} coin.`} confirmLabel="Olish" onConfirm={() => { const id = confirmBuy.id; setConfirmBuy(null); void handleBuy(id); }} onCancel={() => setConfirmBuy(null)} />}
    {confirmOut && <ConfirmSheet title="Hisobdan chiqasizmi?" text="Qayta kirish uchun kod va parol kerak bo‘ladi." confirmLabel="Chiqish" danger onConfirm={signOut} onCancel={() => setConfirmOut(false)} />}
    {openItem && <Sheet title={openItem.topic} subtitle={fmtDate(openItem.lessonDate)} onClose={() => setOpenHomework(null)}
      footer={(openItem.submissionStatus === null || openItem.submissionStatus === 'rejected') ? <button type="submit" form="hw-form" className="m-btn is-block" disabled={submitting || hwFileBusy}>{submitting ? 'Yuborilmoqda…' : <><Send size={16} /> Yuborish</>}</button> : undefined}>
      <div className="st-hw-sub" style={{ '--sj': openSubject.color } as React.CSSProperties}>
        <span className="st-hw-ico"><openSubject.Icon size={20} /></span>
        <span><b>{openSubject.label}</b><small><openKind.Icon size={13} /> {openKind.label}</small></span>
      </div>
      <p className="m-hw-text">{openItem.homework || 'Vazifa matni yo‘q.'}</p>
      {openItem.materialUrl && <a className="m-hw-link" href={assetUrl(openItem.materialUrl)} target="_blank" rel="noreferrer"><BookOpen size={16} /> {openItem.materialName || 'Dars materiali'} (PDF)</a>}
      {openItem.submissionStatus === 'approved' && <Notice tone="success">O‘qituvchi tasdiqladi{openItem.reviewNote ? ` · ${openItem.reviewNote}` : ''}</Notice>}
      {openItem.submissionStatus === 'pending' && <Notice><Clock size={14} /> Ko‘rib chiqilmoqda</Notice>}
      {openItem.submissionStatus === 'rejected' && openItem.reviewNote && <Notice tone="error">{openItem.reviewNote}</Notice>}
      {(openItem.submissionStatus === null || openItem.submissionStatus === 'rejected') && <form id="hw-form" className="m-hw-form" onSubmit={(event) => { event.preventDefault(); void handleSubmit(openItem.lessonId); }}>
        <textarea className="m-field" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={openSubject.placeholder} rows={5} aria-label="Javob" />
        <label className="m-file"><Paperclip size={18} /><span>{hwFileBusy ? 'Yuklanmoqda…' : hwFile ? 'Fayl biriktirildi ✓ (almashtirish)' : openSubject.fileLabel}</span>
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

function GradeHead({ groupName, topic }: { groupName: string; topic: string }) {
  const subject = subjectInfo(groupName);
  return <span className="st-grade-head" style={{ '--sj': subject.color } as React.CSSProperties}>
    <span className="st-hw-ico"><subject.Icon size={20} strokeWidth={2} /></span>
    <span className="m-card-body"><b>{subject.label}</b><small>{topic}</small></span>
  </span>;
}

function GradeCell({ label, value }: { label: string; value: number | null }) {
  return <div className={`m-gcell ${value ? `g${value}` : 'is-none'}`}><small>{label}</small><b>{value ?? '—'}</b></div>;
}

