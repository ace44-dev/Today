import { useNavigate } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import { PageHeader } from '../admin/ui';
import { ProfileView } from './ProfileView';

const ROLE_LABEL: Record<string, string> = {
  superadmin: 'Superadmin', manager: 'Menejer', accountant: 'Moliyachi', examiner: 'Imtihonchi', teacher: 'O‘qituvchi',
  support_teacher: 'Support o‘qituvchi', author: 'Savol tuzuvchi', yurist: 'Yurist', publisher: 'Nashriyot',
  branch: 'Filial', warehouse: 'Ombor',
};

/** Hamma panellar uchun umumiy profil sahifasi: yon paneldagi ism bosilganda ochiladi. */
export default function ProfilePage() {
  const navigate = useNavigate();
  const user = getAdminUser();
  return (
    <div className="space-y-5">
      <PageHeader icon={<UserRound size={24} />} title="Profil" description="Shaxsiy ma’lumotlar va KPI." />
      <ProfileView roleLabel={ROLE_LABEL[user?.role ?? ''] ?? (user?.role ?? '')} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
    </div>
  );
}
