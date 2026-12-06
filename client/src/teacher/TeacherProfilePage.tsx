import { Mail, ShieldCheck } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { MyAvatar } from '../admin/FileUpload';
import { assetUrl } from '../services/siteApi';
import KpiPanel from '../results/KpiPanel';
import './teacher-results.css';

export default function TeacherProfilePage() {
  const user = getAdminUser();
  const initials = user?.fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'U';
  return <div className="teacher-workspace-page results-page">
    <header className="teacher-page-heading">
      <div>
        <span className="teacher-page-eyebrow">O‘qituvchi ish joyi</span>
        <h1>Profil</h1>
        <p>Shaxsiy ma’lumotlar, KPI va uning tarixi.</p>
      </div>
    </header>
    <section className="results-list profile-card">
      <span className="profile-avatar">{user?.avatarUrl ? <img src={assetUrl(user.avatarUrl)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit' }} /> : initials}</span>
      <div>
        <h2>{user?.fullName ?? 'O‘qituvchi'}</h2>
        <p className="profile-line"><ShieldCheck size={15} /> O‘qituvchi</p>
        <p className="profile-line"><Mail size={15} /> {user?.email ?? '—'}</p>
      </div>
      <MyAvatar />
    </section>
    <KpiPanel />
  </div>;
}
