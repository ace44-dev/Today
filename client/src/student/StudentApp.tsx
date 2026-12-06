import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { assetUrl } from '../services/siteApi';
import {
  ArrowRight, BookOpen, BookOpenCheck, Check, ChevronRight,
  CircleUserRound, Clock, Coins, Flame, Gift, GraduationCap, Home, Lock, LogOut,
  RotateCw, Send, ShoppingBag, Sparkles, Star, Ticket, TrendingUp, X,
} from 'lucide-react';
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
const gradeTone = (grade: number | null) => (grade == null ? 'none' : grade >= 5 ? 'top' : grade === 4 ? 'good' : grade === 3 ? 'mid' : 'low');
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

type TelegramWebApp = { initData?: string; ready?: () => void; expand?: () => void };
declare global { interface Window { Telegram?: { WebApp?: TelegramWebApp } } }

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
  const [rankIndex, setRankIndex] = useState(0);
  const tg = window.Telegram?.WebApp;

  const loadDashboard = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [dash, hw] = await Promise.all([getStudentDashboard(), getStudentHomework().catch(() => null)]);
      setDashboard(dash);
      if (hw) setHomework(hw.homework);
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
      setRankIndex(0);
      const hw = await getStudentHomework().catch(() => null);
      if (hw) setHomework(hw.homework);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Profil yuklanmadi.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { tg?.ready?.(); tg?.expand?.(); }, [tg]);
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
  const averagePct = recentAverage != null ? Math.min(100, (recentAverage / 5) * 100) : 0;
  const activityPct = Math.min(100, (Math.min(streakCount, 7) / 7) * 100);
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
  const rankList = profile?.leaderboard ?? [];
  const rankMember = rankList.length ? rankList[rankIndex % rankList.length] : null;

  if (view === 'login') return <main className="st-app st-login">
    <div className="st-login-stage">
      <span className="st-login-badge"><GraduationCap size={22} /></span>
      <p className="st-login-kicker">Today Ta'lim · Roziy maktabi</p>
      <h1>Har kuni bir qadam.<br /><em>Har kuni bir coin.</em></h1>
      <p className="st-login-lead">Baholar, uyga vazifalar va yutuqlaringiz — hammasi bitta joyda. O'qing, bajaring va coin yig'ib sovg'a oling.</p>
      <ul className="st-login-points">
        <li><span><BookOpenCheck size={15} /></span>Baholar va davomat bir joyda</li>
        <li><span><Send size={15} /></span>Uyga vazifani onlayn yuboring</li>
        <li><span><Coins size={15} /></span>Coin yig'ib, sovg'alarga almashtiring</li>
      </ul>
    </div>
    <section className="st-login-card">
      <span className="st-login-logo"><GraduationCap size={25} /></span>
      <p className="st-login-brand">Today <em>Ta'lim</em></p>
      <h2 className="st-login-title">Xush <b>kelibsiz</b></h2>
      <p className="st-login-sub">Kod va parolingiz bilan tizimga kiring.</p>
      {error && <p className="st-login-error" role="alert">{error}</p>}
      <form className="st-login-form" onSubmit={(e) => { e.preventDefault(); void handleLogin(); }}>
        <label className="st-field"><span>Kod</span><input type="text" placeholder="7S-009" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} disabled={busy} autoCapitalize="characters" autoComplete="username" /></label>
        <label className="st-field"><span>Parol</span><input type="password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} disabled={busy} autoComplete="current-password" /></label>
        <button className="st-btn-primary" type="submit" disabled={busy}>{busy ? 'Kirilmoqda…' : <>Kirish <ArrowRight size={17} /></>}</button>
      </form>
      <p className="st-login-hint">Kod va parolni sinf rahbaridan oling.</p>
    </section>
  </main>;

  return <main className="st-app">
    <header className="st-topbar">
      <button className="st-avatar" type="button" onClick={() => goTab('profile')} aria-label="Profil">{initials}</button>
      <div className="st-topbar-titles"><b>Salom, {firstName}</b><small>{todayLabel()}</small></div>
      <div className="st-topbar-actions">
        <span className="st-coin-chip"><Coins size={13} />{coins}</span>
        <button className={`st-icon-btn ${loading ? 'spin' : ''}`} type="button" onClick={() => void loadDashboard()} aria-label="Yangilash"><RotateCw size={15} /></button>
      </div>
    </header>

    <div className="st-content">
      {notice && <div className="st-toast ok" role="status"><Check size={16} />{notice}</div>}
      {error && <div className="st-toast bad" role="alert"><X size={16} />{error}</div>}

      <div className="st-view" key={view}>
        {view === 'home' && <>
          {loading && !dashboard ? <Skeleton /> : dashboard && <>
            <section className="st-grades-card">
              <div className="st-grades-head">
                <div>
                  <h2>Bugungi baholar</h2>
                  <p>Xulq · Uyga vazifa · Dars</p>
                </div>
                <span className="st-head-chip">{todayGrades.length ? 'Bugun' : latestDate ? fmtDate(latestDate) : '—'}</span>
              </div>
              {shownGrades.length ? <div className="st-grades-list">
                {shownGrades.map((grade, i) => <article className="st-grade-item" key={`${grade.lessonDate}-${i}`}>
                  <div className="st-grade-top">
                    <div className="st-grade-subject">
                      <b>{subjectOf(grade.groupName)}</b>
                      <small>{grade.topic}</small>
                    </div>
                    <span className={`st-att ${grade.attendance === 'absent' ? 'no' : grade.attendance === 'late' ? 'late' : 'ok'}`}>
                      {grade.attendance === 'absent' ? 'Kelmadi' : grade.attendance === 'late' ? 'Kechikdi' : 'Qatnashdi'}
                    </span>
                  </div>
                  <div className="st-g3">
                    <GradeCell label="Xulq" value={grade.conductGrade} />
                    <GradeCell label="Vazifa" value={grade.homeworkGrade} />
                    <GradeCell label="Dars" value={grade.lessonGrade} />
                  </div>
                </article>)}
              </div> : <p className="st-empty-line">Hali baho qo'yilmagan.</p>}
              {!todayGrades.length && shownGrades.length > 0 && <p className="st-grades-note">Bugun baho qo'yilmagan — so'nggi dars ko'rsatildi.</p>}
            </section>

            {nextLesson && <section className="st-card">
              <div className="st-card-head"><h2>Keyingi dars</h2><span className="hint">{formatGroupShort(dashboard.student.groupName)}</span></div>
              <div className="st-row">
                <span className="st-date-tile"><strong>{parseLocal(nextLesson.lessonDate).getDate()}</strong><small>{monthShort(nextLesson.lessonDate)}</small></span>
                <div className="st-row-main">
                  <b>{nextLesson.topic}</b>
                  <small>{nextLesson.hasHomework ? <><BookOpenCheck size={11} /> Uyga vazifa bor</> : 'Dars mavzusi'}</small>
                </div>
                {nextLesson.hasHomework && pendingHomework > 0
                  ? <span className="st-count-pill">{pendingHomework}</span>
                  : <span className="st-row-go"><ChevronRight size={14} /></span>}
              </div>
            </section>}

            <section className="st-card">
              <div className="st-card-head"><h2>Akademik ko'rsatkich</h2><span className="st-head-chip">Bu oy</span></div>
              <div className="st-progress">
                <div className="st-progress-row"><span>O'rtacha baho</span><b>{recentAverage != null ? `${recentAverage.toFixed(1)} / 5` : '—'}</b></div>
                <div className="st-progress-track"><span className="st-progress-fill" style={{ width: `${averagePct}%` }} /></div>
              </div>
              <div className="st-progress">
                <div className="st-progress-row"><span>Haftalik faollik</span><b>{Math.min(streakCount, 7)} / 7</b></div>
                <div className="st-progress-track"><span className="st-progress-fill soft" style={{ width: `${activityPct}%` }} /></div>
              </div>
              <button className="st-btn-soft" type="button" onClick={() => goTab('homework')}>
                Vazifalar{pendingHomework > 0 ? ` · ${pendingHomework} ta` : ''} <ArrowRight size={16} />
              </button>
            </section>
          </>}
        </>}

        {view === 'homework' && <>
          <header className="st-page-head">
            <div className="st-page-titles"><h1>Vazifalar</h1><p>Uyga vazifalarni shu yerdan topshiring</p></div>
            {pendingHomework > 0 && <span className="st-count-badge">{pendingHomework} ta</span>}
            <button className={`st-icon-btn ${loading ? 'spin' : ''}`} type="button" onClick={() => void loadHomework()} aria-label="Yangilash"><RotateCw size={15} /></button>
          </header>
          <div className="st-chips" role="tablist" aria-label="Vazifa filtri">
            {homeworkFilters.map((filter) => <button key={filter.id} type="button" role="tab" aria-selected={hwFilter === filter.id} className={`st-chip ${hwFilter === filter.id ? 'active' : ''}`} onClick={() => setHwFilter(filter.id)}>{filter.label}<span>{filter.count}</span></button>)}
          </div>
          {loading && !homework.length ? <Skeleton /> : filteredHomework.length ? <div className="st-card st-hw-list">{filteredHomework.map((item) => {
            const meta = item.submissionStatus ? statusMeta[item.submissionStatus] : null;
            const open = openHomework === item.lessonId;
            return <article key={item.lessonId} className={`st-hw-card ${open ? 'open' : ''}`}>
              <button type="button" className="st-hw-head" onClick={() => { setOpenHomework(open ? null : item.lessonId); setAnswer(item.submissionAnswer ?? ''); setHwFile(item.submissionFileUrl ?? ''); }}>
                <span className={`st-status-dot ${meta?.tone ?? ''}`} />
                <span className="st-hw-main"><strong>{item.topic}</strong><small>{fmtDate(item.lessonDate)}</small></span>
                {meta && <span className={`st-hw-status ${meta.tone}`}>{meta.label}</span>}
                {(!item.submissionStatus || item.submissionStatus === 'rejected') && <span className="st-hw-cta">Topshirish</span>}
                <ChevronRight size={15} className="st-hw-chevron" />
              </button>
              {open && <div className="st-hw-body">
                <p className="st-hw-text">{item.homework}</p>
                {item.materialUrl && <p className="st-hw-text"><a href={assetUrl(item.materialUrl)} target="_blank" rel="noreferrer">{item.materialName || 'Dars materiali'} (PDF)</a></p>}
                {item.submissionStatus === 'approved' && <p className="st-hw-note ok"><Check size={14} /> O'qituvchi tasdiqladi{item.reviewNote ? ` · ${item.reviewNote}` : ''}</p>}
                {item.submissionStatus === 'pending' && <p className="st-hw-note wait"><Clock size={14} /> Ko'rib chiqilmoqda</p>}
                {item.submissionStatus === 'rejected' && item.reviewNote && <p className="st-hw-note bad">{item.reviewNote}</p>}
                {(item.submissionStatus === null || item.submissionStatus === 'rejected') && <form className="st-hw-form" onSubmit={(e) => { e.preventDefault(); void handleSubmit(item.lessonId); }}>
                  <textarea value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Javobingizni shu yerga yozing…" rows={3} />
                  <label className="st-hw-file">
                    <span>{hwFileBusy ? 'Yuklanmoqda…' : hwFile ? 'Fayl biriktirildi ✓ (almashtirish)' : 'Rasm yoki PDF biriktirish'}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" disabled={hwFileBusy} style={{ display: 'block', marginTop: 6 }} onChange={(e) => {
                      const file = e.target.files?.[0]; e.target.value = '';
                      if (!file) return;
                      setHwFileBusy(true); setError('');
                      uploadStudentFile(file).then(setHwFile).catch((cause) => setError(cause instanceof Error ? cause.message : 'Faylni yuklab bo‘lmadi.')).finally(() => setHwFileBusy(false));
                    }} />
                  </label>
                  <button className="st-btn-primary sm" type="submit" disabled={submitting || hwFileBusy}>{submitting ? 'Yuborilmoqda…' : <><Send size={14} /> Yuborish</>}</button>
                </form>}
              </div>}
            </article>;
          })}</div> : <div className="st-card"><div className="st-empty"><BookOpenCheck size={26} /><p>{homework.length ? "Bu filtrda vazifa yo'q" : "Vazifalar yo'q"}</p></div></div>}
        </>}

        {view === 'shop' && <>
          <header className="st-page-head"><div className="st-page-titles"><h1>Do'kon</h1><p>Coinlaringizni sovg'alarga almashtiring</p></div></header>
          {loading && !shop ? <Skeleton /> : shop && <>
            <div className="st-wallet">
              <span className="st-wallet-icon"><Coins size={21} /></span>
              <div className="st-wallet-copy"><strong>{shop.coins}</strong><small>coin balans</small></div>
              <p className="st-wallet-note">Coin yig'ib, sovg'alarga almashtiring</p>
            </div>
            <div className="st-card st-shop-list">{shop.items.map((item) => {
              const afford = shop.coins >= item.costCoins;
              return <div key={item.id} className="st-shop-row">
                <span className="st-shop-icon">{giftIcon(item.title)}</span>
                <div className="st-shop-main"><strong>{item.title}</strong><small>{item.description}</small></div>
                <div className="st-shop-side">
                  <span className="st-cost"><Coins size={11} />{item.costCoins}</span>
                  <button type="button" className="st-buy" disabled={buying !== null || !afford} onClick={() => void handleBuy(item.id)}>
                    {buying === item.id ? '…' : afford ? 'Olish' : 'Yetmadi'}
                  </button>
                </div>
              </div>;
            })}</div>
            {shop.purchases.length > 0 && <section className="st-card">
              <div className="st-card-head"><h2>Xaridlar tarixi</h2></div>
              <div>{shop.purchases.map((purchase) => <div key={purchase.id} className="st-purchase-row">
                <span>{purchase.title}</span><small>{fmtDate(purchase.createdAt.slice(0, 10))}</small><strong>−{purchase.costCoins}</strong>
              </div>)}</div>
            </section>}
          </>}
        </>}

        {view === 'profile' && <>
          <header className="st-page-head"><div className="st-page-titles"><h1>Profil</h1><p>Shaxsiy ma'lumotlar va yutuqlar</p></div></header>
          {loading && !profile ? <Skeleton /> : profile && <>
            <section className="st-profile-head">
              <span className="st-avatar xl">{initials}</span>
              <div>
                <h2>{profile.fullName}</h2>
                <p>{profile.groupName}</p>
                <div className="st-chiprow">{profile.grade && <span>{profile.grade}</span>}{profile.schoolName && <span>{profile.schoolName}</span>}{profile.filialName && <span>{profile.filialName}</span>}</div>
              </div>
            </section>
            <section className="st-stats-grid">
              <Stat icon={<TrendingUp size={15} />} label="O'rtacha baho" value={profile.averageGrade != null ? String(profile.averageGrade) : '—'} />
              <Stat icon={<Flame size={15} />} label="Streak" value={`${profile.streak} kun`} />
              <Stat icon={<Coins size={15} />} label="Coin" value={String(profile.coins)} />
              <Stat icon={<BookOpenCheck size={15} />} label="Guruh" value={profile.groupName.split('·')[0].trim()} />
            </section>

            {rankMember && <section className="st-card st-rank-card">
              <div className="st-card-head">
                <h2>Sinf reytingi</h2>
                <span className="st-head-chip">{rankIndex + 1} / {rankList.length}</span>
              </div>
              <div className={`st-rank-view ${rankMember.fullName === profile.fullName ? 'me' : ''}`}>
                <span className="st-rank-pos">#{rankList.indexOf(rankMember) + 1}</span>
                <span className="st-rank-avatar">{initialsOf(rankMember.fullName)}</span>
                <div className="st-rank-main">
                  <b>{rankMember.fullName}</b>
                  <small>{rankMember.attended} darsda qatnashgan</small>
                </div>
                <span className="st-rank-score">{rankMember.averageGrade ?? '—'}</span>
              </div>
              <button className="st-btn-soft" type="button" onClick={() => setRankIndex((i) => (i + 1) % rankList.length)}>
                Keyingisi <ArrowRight size={16} />
              </button>
              <div className="st-rank-dots" aria-hidden="true">
                {rankList.map((member, i) => <span key={member.fullName} className={i === rankIndex % rankList.length ? 'on' : ''} />)}
              </div>
            </section>}

            <section className="st-card">
              <div className="st-card-head"><h2>Yutuqlar</h2><span className="hint">{unlockedBadges} / 4</span></div>
              <div>
                <Badge icon={<Flame size={17} />} label="Streak" desc={`${profile.streak} kun`} active={profile.streak >= 3} />
                <Badge icon={<Star size={17} />} label="A'lo" desc="4.5+ o'rtacha" active={(profile.averageGrade ?? 0) >= 4.5} />
                <Badge icon={<Coins size={17} />} label="To'plovchi" desc="100+ coin" active={profile.coins >= 100} />
                <Badge icon={<Check size={17} />} label="Faol" desc="Vazifa topshiradi" active={homework.some((h) => h.submissionStatus === 'approved')} />
              </div>
            </section>
          </>}
          <button className="st-logout" type="button" onClick={signOut}><LogOut size={15} /> Chiqish</button>
        </>}
      </div>
    </div>

    <nav className="st-tabbar" aria-label="Bo'limlar">
      <TabButton active={activeTab === 'home'} onClick={() => goTab('home')} icon={<Home size={20} />} label="Bosh" />
      <TabButton active={activeTab === 'homework'} onClick={() => goTab('homework')} icon={<BookOpenCheck size={20} />} label="Vazifalar" badge={pendingHomework || undefined} />
      <TabButton active={activeTab === 'shop'} onClick={() => goTab('shop')} icon={<ShoppingBag size={20} />} label="Do'kon" />
      <TabButton active={activeTab === 'profile'} onClick={() => goTab('profile')} icon={<CircleUserRound size={20} />} label="Profil" />
    </nav>
  </main>;
}

function formatGroupShort(groupName: string) {
  const [grade, subject] = groupName.split('·').map((part) => part.trim());
  return subject ? `${grade} · ${subject}` : groupName;
}

function GradeCell({ label, value }: { label: string; value: number | null }) {
  return <div className={`st-g3-cell ${gradeTone(value)}`}>
    <span>{label}</span>
    <strong>{value ?? '—'}</strong>
  </div>;
}

function TabButton({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: ReactNode; label: string; badge?: number }) {
  return <button type="button" className={active ? 'active' : ''} onClick={onClick} aria-current={active ? 'page' : undefined}>
    <span className="st-tab-icon">{icon}{badge ? <i className="st-tab-badge">{badge}</i> : null}</span><span>{label}</span>
  </button>;
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="st-stat"><span className="st-stat-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div>;
}

function Badge({ icon, label, desc, active }: { icon: ReactNode; label: string; desc: string; active: boolean }) {
  return <div className={`st-badge-row ${active ? 'active' : 'locked'}`}>
    <span className="st-badge-icon">{icon}</span>
    <div className="st-badge-main"><strong>{label}</strong><small>{desc}</small></div>
    <span className="st-badge-state">{active ? <Check size={14} /> : <Lock size={13} />}</span>
  </div>;
}

function Skeleton() {
  return <div className="st-skeleton"><span /><span /><span /></div>;
}
