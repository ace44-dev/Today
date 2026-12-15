import { LogOut, Mail, ShieldCheck } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import MyKpiCard from '../results/MyKpiCard';
import { secondaryButton } from '../admin/ui';

/** Profil ichidagi ma'lumot: ism, rol, login (faqat ko'rish), KPI va chiqish. Login/parol shu yerda o'zgarmaydi. */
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
          <LogOut size={16} /> Tizimdan chiqish
        </button>
      </section>
      <MyKpiCard />
    </div>
  );
}
