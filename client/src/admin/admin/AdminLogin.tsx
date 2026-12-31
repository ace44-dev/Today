import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { consumeSignedOutFlag, freshSessionUrl, homePathFor, loginAdmin, pairTabletWithCode, type LoginResponse } from '../../services/auth';
import { canEnterModule, isModuleName, isOnRoleHost, moduleForRole, modulePath, moduleUrl, type ModuleSubdomain } from '../../services/subdomains';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pairMode, setPairMode] = useState(false);
  const [pairCode, setPairCode] = useState('');
  /** Server blok qo'ysa, shuncha soniya yangi so'rov yuborilmaydi (taymer parol maydoni ostida). */
  const [cooldown, setCooldown] = useState(0);
  const clock = (total: number) => {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  /** Kirish muvaffaqiyatli bo'lgach rolga mos modul va sahifaga o'tadi (parol va planshet kodi uchun umumiy). */
  const finishLogin = (account: LoginResponse) => {
      const afterSignOut = consumeSignedOutFlag() || new URLSearchParams(location.search).get('signedOut') === '1';
      const originRoute = afterSignOut ? undefined : location.state?.from;
      const from = afterSignOut ? null : originRoute
        ? `${originRoute.pathname ?? '/'}${originRoute.search ?? ''}${originRoute.hash ?? ''}`
        : new URLSearchParams(location.search).get('returnTo');
      const params = new URLSearchParams(location.search);
      const requested = (afterSignOut ? null : params.get('returnModule')) ?? (from ? from.split(/[/?#]/)[1] : '');
      // So'ralgan modul faqat rol unga kira olsa hisobga olinadi; aks holda rolning o'z moduli (aylanib qolmaslik uchun).
      const target: ModuleSubdomain = isModuleName(requested) && requested !== 'superadmin' && requested !== 'manager' && canEnterModule(account.user.role, requested)
        ? requested
        : moduleForRole(account.user.role);
      // Qaytish manzili berilmasa, rolning o'z bosh sahifasiga o'tiladi.
      const destination = target === 'warehouse' || target === 'branch' || target === 'qabul' || target === 'publisher'
        ? undefined
        : from ?? (target === 'superadmin' || target === 'manager' || target === 'yurist' || target === 'accountant' || target === 'hr' || target === 'support' ? homePathFor(account.user.role) : undefined);
      const path = modulePath(target, destination);
      if (!isOnRoleHost(target, account.user.role)) {
        window.location.assign(freshSessionUrl(moduleUrl(target, path, account.user.role)));
        return;
      }
      navigate(path, { replace: true });
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (cooldown > 0) return;
    setError('');
    setLoading(true);
    try {
      finishLogin(await loginAdmin(email.trim(), password));
    } catch (err) {
      const wait = (err as { retryAfterSeconds?: number }).retryAfterSeconds;
      if (typeof wait === 'number' && wait > 0) setCooldown(Math.ceil(wait));
      setError(
        err instanceof Error
          ? err.message
          : 'Tizimga kirişda xatolik yuz berdi.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handlePair = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      finishLogin(await pairTabletWithCode(pairCode));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Planşetni ulab bölmadi.');
    } finally {
      setLoading(false);
    }
  };

  const field = 'h-14 w-full rounded-2xl border border-white/60 bg-white/55 pl-12 text-[15px] text-[#14153a] shadow-[inset_0_1px_0_rgba(255,255,255,.8)] outline-none backdrop-blur-md transition placeholder:text-[#7d7fa0] hover:bg-white/70 focus:border-[#14153a]/70 focus:bg-white/85 focus:ring-4 focus:ring-[#c6f51d]/50';
  return (
    <main className="lg-screen relative isolate flex min-h-screen items-center justify-center overflow-hidden px-5 py-12 font-[Inter,system-ui,sans-serif] text-[#14153a]">
      <div aria-hidden="true" className="lg-blob lg-blob-a" />
      <div aria-hidden="true" className="lg-blob lg-blob-b" />
      <div aria-hidden="true" className="lg-blob lg-blob-c" />
      <div aria-hidden="true" className="lg-grid" />

      <div className="lg-enter w-full max-w-[460px]">
        <div className="lg-card relative rounded-[32px] border border-white/60 bg-white/35 p-8 backdrop-blur-2xl backdrop-saturate-150 sm:p-11">
          <div className="mb-7 flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#14153a] text-xl font-extrabold text-[#c6f51d] shadow-[0_8px_20px_-8px_rgba(20,21,58,.6)]">T</span>
            <div className="leading-tight"><b className="block text-lg tracking-tight">Today Ta’lim</b><small className="text-xs font-medium text-[#55577c]">Boşqaruv paneli</small></div>
          </div>
          <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.035em]">Hisobingizga <span className="lg-mark">kiring</span></h2>
          <p className="mt-3 text-[15px] leading-6 text-[#4b4d72]">Xodim, öqituvçi, ombor, filial yoki naşriyot hisobingiz bilan kiring.</p>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5">
            <div>
              <label htmlFor="admin-email" className="mb-2 block text-sm font-semibold">Email manzil</label>
              <div className="group relative">
                <Mail aria-hidden="true" size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7d7fa0] transition-colors group-focus-within:text-[#14153a]" />
                <input id="admin-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@manzil.uz" autoComplete="username" required className={`${field} pr-4`} />
              </div>
            </div>

            <div>
              <label htmlFor="admin-password" className="mb-2 block text-sm font-semibold">Parol</label>
              <div className="group relative">
                <LockKeyhole aria-hidden="true" size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#7d7fa0] transition-colors group-focus-within:text-[#14153a]" />
                <input id="admin-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Parolingizni kiriting" autoComplete="current-password" required className={`${field} pr-14`} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-[#6b6d8a] transition hover:bg-white/70 hover:text-[#14153a]" aria-label={showPassword ? 'Parolni yaşiriş' : 'Parolni körsatiş'}>
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            {cooldown > 0 && <p role="timer" aria-live="polite" className="-mt-2 text-sm font-semibold text-[#b42318]">Qayta urinish uchun {clock(cooldown)} kuting</p>}
            {error && <div role="alert" className="rounded-2xl border border-[#f5c9c4] bg-[#fff5f4]/80 px-4 py-3 text-sm leading-5 text-[#b42318] backdrop-blur">{error}</div>}

            <button type="submit" disabled={loading || cooldown > 0} className="lg-btn group relative flex h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-[#14153a] px-5 text-base font-bold text-[#c6f51d] transition active:scale-[.99] disabled:cursor-wait disabled:opacity-70">
              {loading ? <LoaderCircle size={19} className="animate-spin" /> : null}
              {loading ? 'Tekşirilmoqda…' : cooldown > 0 ? `Kuting: ${clock(cooldown)}` : 'Tizimga kiriş'}
              {!loading && cooldown <= 0 && <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />}
            </button>
          </form>

          <div className="mt-5">
            {!pairMode ? (
              <button type="button" onClick={() => { setPairMode(true); setError(''); }} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-white/60 bg-white/40 px-4 py-3 text-sm font-semibold text-[#14153a] transition hover:bg-white/70">
                <KeyRound size={16} /> Planşetni kod bilan ulaş
              </button>
            ) : (
              <form onSubmit={handlePair} className="space-y-3">
                <label htmlFor="pair-code" className="block text-sm font-semibold">Imtihonchi bergan kod</label>
                <input id="pair-code" value={pairCode} onChange={(e) => setPairCode(e.target.value.toUpperCase())} placeholder="XXXX-XXXX" maxLength={9} autoComplete="off" autoCapitalize="characters" spellCheck={false} required className="h-14 w-full rounded-2xl border border-white/60 bg-white/55 px-4 text-center font-mono text-2xl font-bold tracking-[0.3em] text-[#14153a] outline-none focus:border-[#14153a]" />
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setPairMode(false); setPairCode(''); setError(''); }} className="h-12 flex-1 rounded-2xl border border-white/60 bg-white/40 text-sm font-semibold">Orqaga</button>
                  <button type="submit" disabled={loading || pairCode.replace(/[^A-Za-z0-9]/g, '').length < 8} className="flex h-12 flex-[2] items-center justify-center gap-2 rounded-2xl bg-[#14153a] text-sm font-bold text-white disabled:opacity-50">
                    {loading ? <LoaderCircle size={17} className="animate-spin" /> : <KeyRound size={16} />} Ulaş
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="mt-7 flex items-center justify-center gap-2 border-t border-white/60 pt-5 text-xs font-medium text-[#55577c]">
            <ShieldCheck size={15} /> Ma’lumotlaringiz himoyalangan
          </div>
        </div>
      </div>
      <style>{`
        .lg-screen { background: linear-gradient(135deg, #eef1ff 0%, #f4f9dd 55%, #e3f7c0 100%); }
        .lg-blob { position: absolute; z-index: -1; border-radius: 50%; filter: blur(60px); opacity: .9; }
        .lg-blob-a { top: -12%; left: -8%; width: 38rem; height: 38rem; background: #c6f51d; animation: lg-float 16s ease-in-out infinite; }
        .lg-blob-b { bottom: -18%; right: -6%; width: 40rem; height: 40rem; background: #8f93ff; opacity: .55; animation: lg-float 20s ease-in-out infinite reverse; }
        .lg-blob-c { top: 38%; left: 52%; width: 22rem; height: 22rem; background: #14153a; opacity: .28; animation: lg-float 24s ease-in-out infinite; }
        .lg-grid { position: absolute; inset: 0; z-index: -1; background-image: radial-gradient(rgba(20,21,58,.12) 1px, transparent 1px); background-size: 28px 28px; mask-image: radial-gradient(ellipse at center, #000 30%, transparent 75%); }
        .lg-card { box-shadow: 0 30px 80px -30px rgba(20,21,58,.45), inset 0 1px 0 rgba(255,255,255,.9), inset 0 0 0 1px rgba(255,255,255,.25); }
        .lg-card input:-webkit-autofill,
        .lg-card input:-webkit-autofill:hover,
        .lg-card input:-webkit-autofill:focus { -webkit-text-fill-color: #14153a; caret-color: #14153a; box-shadow: 0 0 0 1000px rgba(255,255,255,.92) inset; transition: background-color 9999s ease-out 0s; }
        .lg-mark { background: linear-gradient(transparent 62%, #c6f51d 62%); padding: 0 .12em; }
        .lg-btn { box-shadow: 0 14px 28px -12px rgba(20,21,58,.7); }
        .lg-btn::after { content: ""; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(198,245,29,.25) 50%, transparent 70%); transform: translateX(-120%); transition: transform .7s; }
        .lg-btn:hover::after { transform: translateX(120%); }
        .lg-enter { animation: login-enter .6s cubic-bezier(.2,.7,.2,1) both; }
        @keyframes lg-float { 0%,100% { transform: translate(0,0) scale(1); } 50% { transform: translate(40px,-30px) scale(1.08); } }
        @keyframes login-enter { from { opacity: 0; transform: translateY(16px) scale(.98); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }
      `}</style>
    </main>
  );
}
