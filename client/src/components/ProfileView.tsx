import { useState, type FormEvent } from 'react';
import { CircleAlert, CircleCheck, KeyRound, LoaderCircle, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { changePassword } from '../services/academicApi';
import { inputClass, primaryButton, secondaryButton } from '../admin/ui';

/** O'z parolini almashtirish: joriy parol shart, yangi parol kamida 8 belgi (server ham shuni tekshiradi). */
export function PasswordCard() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    if (!current) { setError('Joriy parolni kiriting.'); return; }
    if (next.length < 8) { setError('Yangi parol kamida 8 belgi bölişi kerak.'); return; }
    if (next !== again) { setError('Yangi parol va takrori bir xil emas.'); return; }
    if (next === current) { setError('Yangi parol joriy paroldan farq qilişi kerak.'); return; }
    setSaving(true); setError('');
    try {
      await changePassword(current, next);
      setCurrent(''); setNext(''); setAgain('');
      setDone(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Parolni almaştirib bölmadi.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="flex items-center gap-2 text-base font-bold text-gray-900"><KeyRound size={17} /> Parolni almaştiriş</h3>
      <p className="mt-1 text-sm text-gray-600">Joriy parolni kiriting va yangi parol qöying (kamida 8 belgi).</p>
      <form onSubmit={submit} className="mt-4 grid max-w-md gap-3">
        <label className="grid gap-1 text-sm font-medium text-gray-700">Joriy parol
          <input className={inputClass} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-medium text-gray-700">Yangi parol
          <input className={inputClass} type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="grid gap-1 text-sm font-medium text-gray-700">Yangi parolni takrorlang
          <input className={inputClass} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
        {error && <p className="flex items-center gap-1.5 text-sm text-red-600" role="alert"><CircleAlert size={15} /> {error}</p>}
        {done && <p className="flex items-center gap-1.5 text-sm text-green-700" role="status"><CircleCheck size={15} /> Parol almaştirildi.</p>}
        <div><button type="submit" className={primaryButton} disabled={saving}>{saving ? <><LoaderCircle size={15} className="is-spinning" /> Saqlanmoqda…</> : 'Parolni saqlaş'}</button></div>
      </form>
    </section>
  );
}

/** Profil ichidagi ma'lumot: ism, rol, login (faqat ko'rish), parolni almashtirish va chiqish. */
export function ProfileView({ roleLabel, onLogout }: { roleLabel: string; onLogout: () => void }) {
  const user = getAdminUser();
  const initials = (user?.fullName ?? '').trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5">
        <span className="grid h-16 w-16 shrink-0 place-items-center rounded-full bg-green-100 text-xl font-bold text-green-800">{initials}</span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-xl font-bold text-gray-900">{user?.fullName ?? '—'}</h2>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-600"><ShieldCheck size={15} /> {roleLabel}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm text-gray-600"><Mail size={15} /> {user?.email ?? '—'}</p>
        </div>
        <button type="button" onClick={onLogout} className={`${secondaryButton} !text-red-600 hover:!border-red-300 hover:!bg-red-50`}>
          <LogOut size={16} /> Tizimdan çiqiş
        </button>
      </section>
      <PasswordCard />
    </div>
  );
}
