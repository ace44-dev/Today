import { Mail, ShieldCheck, UserRound } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { MyAvatar } from '../admin/FileUpload';
import { assetUrl } from '../services/siteApi';
import MyEarningsCard from './MyEarningsCard';
import { PasswordNote } from '../components/ProfileView';
import { PageHeader } from '../admin/ui';
import './teacher-results.css';

export default function TeacherProfilePage() {
  const user = getAdminUser();
  const initials = user?.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  return <div className="teacher-workspace-page results-page">
    <PageHeader icon={<UserRound size={24} />} title="Profil" description="Şaxsiy ma’lumotlar, oylik, KPI va uning tarixi." />
    <section className="results-list profile-card">
      <span className="profile-avatar">{user?.avatarUrl ? <img src={assetUrl(user.avatarUrl)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : initials}</span>
      <div>
        <h2>{user?.fullName ?? 'Öqituvçi'}</h2>
        <p className="profile-line"><ShieldCheck size={15} /> Öqituvçi</p>
        <p className="profile-line"><Mail size={15} /> {user?.email ?? '—'}</p>
      </div>
      <MyAvatar />
    </section>
    <MyEarningsCard />
    <PasswordNote />
  </div>;
}
