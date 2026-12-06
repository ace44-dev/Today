import { useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { homePathFor, loginAdmin } from '../../services/auth';
import { isModuleSubdomain, modulePath, moduleUrl, panelModuleFor, type ModuleSubdomain } from '../../services/subdomains';

export default function AdminLogin() {
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const originRoute = location.state?.from;
      const from = originRoute
        ? `${originRoute.pathname ?? '/'}${originRoute.search ?? ''}${originRoute.hash ?? ''}`
        : new URLSearchParams(location.search).get('returnTo');
      const account = await loginAdmin(email.trim(), password);
      const publisherRequested = new URLSearchParams(location.search).get('returnModule') === 'publisher'
        || Boolean(from && (from === '/publisher' || from.startsWith('/publisher/')));
      const examinerRequested = new URLSearchParams(location.search).get('returnModule') === 'examiner'
        || Boolean(from && (from === '/examiner' || from.startsWith('/examiner/')));
      const yuristRequested = new URLSearchParams(location.search).get('returnModule') === 'yurist'
        || Boolean(from && (from === '/yurist' || from.startsWith('/yurist/')));
      const target: ModuleSubdomain = account.user.role === 'yurist' || yuristRequested
        ? 'yurist'
        : account.user.role === 'teacher'
        ? 'teacher'
        : account.user.role === 'warehouse'
          ? 'warehouse'
          : account.user.role === 'branch'
            ? 'branch'
            : account.user.role === 'tablet'
              ? 'qabul'
            : account.user.role === 'examiner' || examinerRequested
              ? 'examiner'
              : account.user.role === 'publisher' || publisherRequested ? 'publisher' : panelModuleFor(account.user.role);
      // Qaytish manzili berilmasa, rolning o'z bosh sahifasiga o'tiladi.
      const destination = target === 'warehouse' || target === 'branch' || target === 'qabul' || target === 'publisher'
        ? undefined
        : from ?? (target === 'superadmin' || target === 'manager' || target === 'yurist' ? homePathFor(account.user.role) : undefined);
      const path = modulePath(target, destination);
      if (!isModuleSubdomain(target)) {
        window.location.assign(moduleUrl(target, path));
        return;
      }
      navigate(path, { replace: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Tizimga kirishda xatolik yuz berdi.',
      );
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
            <div className="leading-tight"><b className="block text-lg tracking-tight">Today Ta’lim</b><small className="text-xs font-medium text-[#55577c]">Boshqaruv paneli</small></div>
          </div>
          <h2 className="text-[34px] font-extrabold leading-[1.1] tracking-[-0.035em]">Hisobingizga <span className="lg-mark">kiring</span></h2>
          <p className="mt-3 text-[15px] leading-6 text-[#4b4d72]">Xodim, o‘qituvchi, ombor, filial yoki nashriyot hisobingiz bilan kiring.</p>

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
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-[#6b6d8a] transition hover:bg-white/70 hover:text-[#14153a]" aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}>
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            {error && <div role="alert" className="rounded-2xl border border-[#f5c9c4] bg-[#fff5f4]/80 px-4 py-3 text-sm leading-5 text-[#b42318] backdrop-blur">{error}</div>}

            <button type="submit" disabled={loading} className="lg-btn group relative flex h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-[#14153a] px-5 text-base font-bold text-[#c6f51d] transition active:scale-[.99] disabled:cursor-wait disabled:opacity-70">
              {loading ? <LoaderCircle size={19} className="animate-spin" /> : null}
              {loading ? 'Tekshirilmoqda…' : 'Tizimga kirish'}
              {!loading && <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />}
            </button>
          </form>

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
