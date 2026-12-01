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
import { loginAdmin } from '../../services/auth';
import { loginQabul } from '../../services/qabulAuth';
import { isModuleSubdomain, modulePath, moduleUrl, type ModuleSubdomain } from '../../services/subdomains';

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
      try {
        const account = await loginAdmin(email.trim(), password);
        const publisherRequested = new URLSearchParams(location.search).get('returnModule') === 'publisher'
          || Boolean(from && (from === '/publisher' || from.startsWith('/publisher/')));
        const target: ModuleSubdomain = account.user.role === 'teacher'
          ? 'teacher'
          : account.user.role === 'publisher' || publisherRequested ? 'publisher' : 'admin';
        const path = modulePath(target, from ?? undefined);
        if (!isModuleSubdomain(target)) {
          window.location.assign(moduleUrl(target, path));
          return;
        }
        navigate(path, { replace: true });
      } catch (adminError) {
        const status = (adminError as { status?: number } | null)?.status;
        // 400: Qabul username/password may not satisfy the shared LMS email/password rules.
        if (status !== 400 && status !== 401) throw adminError;
        await loginQabul(email.trim(), password);
        const fromPath = from ? new URL(from, window.location.origin).pathname : '';
        const isOperationsPath = /^\/(?:admin\/)?(?:manager|examiner)\/?$/.test(fromPath);
        const qabulTarget: ModuleSubdomain = isOperationsPath ? 'admin' : 'qabul';
        const path = modulePath(qabulTarget, from ?? undefined);
        if (!isModuleSubdomain(qabulTarget)) {
          window.location.assign(moduleUrl(qabulTarget, path));
          return;
        }
        navigate(path, { replace: true });
      }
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

  return (
    <main className="login-screen relative isolate flex min-h-screen overflow-hidden bg-[#f5f7f1] text-[#14271b]">
      <div aria-hidden="true" className="pointer-events-none absolute -right-28 -top-40 h-[34rem] w-[34rem] rounded-full border border-[#dce6d7]" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-24 h-[25rem] w-[25rem] rounded-full border border-[#e3eadf]" />

      <section className="login-content flex min-h-screen flex-1 items-center justify-center px-5 pb-10 pt-24 sm:px-10 lg:px-12">
        <div className="login-content-wrap w-full max-w-[430px] animate-[login-enter_.55s_cubic-bezier(.2,.7,.2,1)_both]">
          <div className="login-card rounded-[28px] border border-[#e6eae2] bg-white p-7 shadow-[0_24px_80px_-38px_rgba(21,52,31,.24)] sm:p-10">
            <div className="mb-8">
              <span className="mb-5 grid h-12 w-12 place-items-center rounded-2xl bg-[#eff6e8] text-[#245b34]">
                <LockKeyhole size={22} />
              </span>
              <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.22em] text-[#66834e]">Xush kelibsiz</p>
              <h2 className="text-[30px] font-semibold leading-tight tracking-[-0.04em] text-[#14271b]">Hisobingizga kiring</h2>
              <p className="mt-2 text-sm leading-6 text-[#778278]">Admin, o‘qituvchi, Qabul yoki Nashriyot hisobingiz bilan kiring.</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label htmlFor="admin-email" className="mb-2 block text-[13px] font-semibold text-[#334638]">Email yoki login</label>
                <div className="group relative">
                  <Mail aria-hidden="true" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#98a49a] transition-colors group-focus-within:text-[#28633a]" />
                  <input
                    id="admin-email"
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email yoki Qabul logini"
                    autoComplete="username"
                    required
                    className="h-[52px] w-full rounded-[14px] border border-[#e1e7df] bg-[#fcfdfb] pl-11 pr-4 text-sm text-[#1b3021] outline-none transition placeholder:text-[#a3ada4] hover:border-[#cbd8c9] focus:border-[#43804a] focus:bg-white focus:ring-4 focus:ring-[#43804a]/10"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="admin-password" className="mb-2 block text-[13px] font-semibold text-[#334638]">Parol</label>
                <div className="group relative">
                  <LockKeyhole aria-hidden="true" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#98a49a] transition-colors group-focus-within:text-[#28633a]" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Parolingizni kiriting"
                    autoComplete="current-password"
                    required
                    className="h-[52px] w-full rounded-[14px] border border-[#e1e7df] bg-[#fcfdfb] pl-11 pr-12 text-sm text-[#1b3021] outline-none transition placeholder:text-[#a3ada4] hover:border-[#cbd8c9] focus:border-[#43804a] focus:bg-white focus:ring-4 focus:ring-[#43804a]/10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-[#879489] transition hover:bg-[#f0f4ed] hover:text-[#285c37] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#43804a]"
                    aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko‘rsatish'}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <div role="alert" className="rounded-xl border border-[#f2d4ce] bg-[#fff7f5] px-4 py-3 text-sm leading-5 text-[#a13d2d]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="group mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#17472c] px-5 text-sm font-bold text-white shadow-[0_10px_22px_-12px_rgba(23,71,44,.65)] transition hover:-translate-y-0.5 hover:bg-[#103d27] hover:shadow-[0_14px_26px_-12px_rgba(23,71,44,.7)] disabled:cursor-wait disabled:opacity-70"
              >
                {loading ? <LoaderCircle size={18} className="animate-spin" /> : null}
                {loading ? 'Tekshirilmoqda…' : 'Tizimga kirish'}
                {!loading && <ArrowRight size={17} className="transition-transform group-hover:translate-x-1" />}
              </button>
            </form>

            <div className="mt-7 flex items-center justify-center gap-2 border-t border-[#edf0eb] pt-5 text-[11px] text-[#89948a]">
              <ShieldCheck size={14} className="text-[#66834e]" />
              Ma’lumotlaringiz himoyalangan
            </div>
          </div>
        </div>
      </section>
      <style>{`@keyframes login-enter { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } } @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; } }`}</style>
    </main>
  );
}
