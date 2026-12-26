import { KeyRound, LogOut, Mail, ShieldCheck } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { secondaryButton } from '../admin/ui';
import MyPayCard from './MyPayCard';
import MyEarningsCard from '../teacher/MyEarningsCard';
import PartnerCard from './PartnerCard';

/** O'z parolini almashtirish: joriy parol shart, yangi parol kamida 8 belgi (server ham shuni tekshiradi). */
/** Parolni xodim o'zi almashtira olmaydi: faqat superadmin (Xodimlar sahifasi). */
export function PasswordNote() {
  return (
    <p className="flex items-center gap-2 rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-600">
      <KeyRound size={16} className="shrink-0 text-gray-500" /> Parolni faqat Yoshulli almaştiradi. Unutsangiz, unga murojaat qiling.
    </p>
  );
}

/** Profil ichidagi ma'lumot: ism, rol, login (faqat ko'rish), oylik va chiqish. */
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
      {user?.role === 'teacher' || user?.role === 'support_teacher' ? <MyEarningsCard /> : <MyPayCard />}
      <PartnerCard />
      <PasswordNote />
    </div>
  );
}
