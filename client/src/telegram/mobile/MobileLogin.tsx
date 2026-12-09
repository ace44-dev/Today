import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Eye, EyeOff, GraduationCap, Lock, RotateCw, ShieldCheck } from 'lucide-react';
import { haptic, telegram } from './telegramChrome';
import './mobile.css';

type Props = {
  role?: string;
  title: string;
  subtitle: string;
  identifier: {
    label: string; placeholder: string; icon: ReactNode; value: string; onChange: (value: string) => void;
    type?: 'text' | 'email'; inputMode?: 'text' | 'email' | 'tel'; autoCapitalize?: 'none' | 'characters'; autoComplete?: string;
  };
  password: string;
  onPassword: (value: string) => void;
  busy: boolean;
  error: string;
  onSubmit: () => void;
  hint: string;
  /** Kirishdan keyin Telegram sarlavhasi qaytadigan rang. */
  restoreChrome?: string;
};

/** O'qituvchi va o'quvchi mini-ilovalari uchun yagona kirish ekrani. */
export default function MobileLogin({ role, title, subtitle, identifier, password, onPassword, busy, error, onSubmit, hint, restoreChrome = 'bg_color' }: Props) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const previous = document.body.style.background;
    document.body.style.background = '#f4f5f8';
    const app = telegram();
    try { app?.setHeaderColor?.('#f4f5f8'); app?.setBackgroundColor?.('#f4f5f8'); } catch { /* eski Telegram */ }
    return () => {
      document.body.style.background = previous;
      try { app?.setHeaderColor?.(restoreChrome); app?.setBackgroundColor?.(restoreChrome); } catch { /* eski Telegram */ }
    };
  }, [restoreChrome]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    haptic.light();
    onSubmit();
  }

  return <main className="m-app m-login">
    <span className="m-login-orb" aria-hidden /><span className="m-login-orb is-2" aria-hidden />
    <header className="m-login-top">
      <span className="m-login-mark"><GraduationCap size={24} /></span>
      <b>Today Ta’lim</b>
      {role && <span className="m-login-role">{role}</span>}
    </header>
    <div className="m-login-head">
      <h1>{title}</h1>
      <p>{subtitle}</p>
    </div>
    <section className="m-login-card">
      <form className="m-login-form" onSubmit={submit} noValidate>
        {error && <p className="m-login-error" role="alert">{error}</p>}
        <label className="m-input">
          <span>{identifier.label}</span>
          <div>
            {identifier.icon}
            <input type={identifier.type ?? 'text'} inputMode={identifier.inputMode} autoCapitalize={identifier.autoCapitalize ?? 'none'} autoComplete={identifier.autoComplete ?? 'username'} autoCorrect="off" spellCheck={false} enterKeyHint="next" placeholder={identifier.placeholder} value={identifier.value} onChange={(event) => identifier.onChange(event.target.value)} disabled={busy} />
          </div>
        </label>
        <label className="m-input">
          <span>Parol</span>
          <div>
            <Lock size={20} />
            <input type={show ? 'text' : 'password'} autoComplete="current-password" enterKeyHint="go" placeholder="Parolingiz" value={password} onChange={(event) => onPassword(event.target.value)} disabled={busy} />
            <button type="button" className="m-eye" onClick={() => setShow((value) => !value)} aria-label={show ? 'Parolni yashirish' : 'Parolni ko‘rsatish'} aria-pressed={show}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</button>
          </div>
        </label>
        <button className="m-login-btn" type="submit" disabled={busy}>{busy ? <><RotateCw size={20} className="m-spin" /> Kirilmoqda…</> : 'Kirish'}</button>
      </form>
      <p className="m-login-foot"><ShieldCheck size={16} /> {hint}</p>
    </section>
  </main>;
}
