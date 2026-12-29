import { useNavigate } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import { getAdminUser, logoutAdmin } from '../services/auth';
import { PageHeader } from '../admin/ui';
import { ProfileView } from './ProfileView';

const ROLE_LABEL: Record<string, string> = {
  superadmin: 'Yoshulli', manager: 'Menejer', accountant: 'Moliyaçi', examiner: 'Imtihonçi', teacher: 'Öqituvçi',
  support_teacher: 'Support öqituvçi', author: 'Savol tuzuvçi', yurist: 'Yurist', publisher: 'Naşriyot',
  branch: 'Filial', warehouse: 'Ombor',
  head_manager: 'Bosh menejer', chief_accountant: 'Bosh moliyaçi', head_teacher: 'Bosh öqituvçi', sales: 'Sotuv menejeri', project_manager: 'Loyihalar menejeri',
};

/** Hamma panellar uchun umumiy profil sahifasi: yon paneldagi ism bosilganda ochiladi. */
export default function ProfilePage() {
  const navigate = useNavigate();
  const user = getAdminUser();
  return (
    <div className="space-y-5">
      <PageHeader icon={<UserRound size={24} />} title="Profil" description="Şaxsiy ma’lumotlar va parolni almaştiriş." />
      <ProfileView roleLabel={ROLE_LABEL[user?.role ?? ''] ?? (user?.role ?? '')} onLogout={() => { logoutAdmin(true); navigate('/login', { replace: true }); }} />
    </div>
  );
}
