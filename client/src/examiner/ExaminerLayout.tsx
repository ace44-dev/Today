import { useState } from 'react';
import { LogOut } from 'lucide-react';
import AvatarFace from '../components/AvatarFace'
import { useNavigate } from 'react-router-dom';

import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import HeaderMonthStats from '../components/HeaderMonthStats';
import KpiPill from '../results/KpiPill';
import ProfileDialog from '../components/ProfileDialog';
import { moduleUrl } from '../services/subdomains';
import ExaminerDashboard from './ExaminerDashboard';
import '../teacher/tp.css';
import './tp-examiner.css';

export default function ExaminerLayout() {
  const navigate = useNavigate();
  const [profileOpen, setProfileOpen] = useState(false);
  const user = getAdminUser();
  const fullName = user?.fullName ?? 'Imtihonçi';
  const initials = fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  function signOut() {
    logoutAdmin(true);
    navigate('/login', { replace: true });
  }

  return <div className="tp-app tp-xshell">
    <div className="tp-content">
      <header className="tp-topbar tp-xbar">
        <a className="tp-brand" href="/"><span className="tp-brand-mark" aria-hidden="true">T</span><span className="tp-brand-copy"><b>Today Ta’lim</b><small>Imtihon markazi</small></span></a>
        <div className="tp-topbar-end">
          <HeaderMonthStats />
          <KpiPill />
          <NotificationBell tasksHref={moduleUrl('superadmin', '/tasks')} />
          <button type="button" onClick={() => setProfileOpen(true)} title="Profil" aria-label={`Profil: ${fullName}`} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: 0, border: 0, background: 'transparent', color: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
            <span className="tp-user-avatar" aria-hidden="true"><AvatarFace fallback={initials} /></span>
            <span className="tp-user-copy tp-xuser"><b>{fullName}</b><small>Imtihonçi</small></span>
          </button>
          <button type="button" className="tp-icon-btn" onClick={signOut} title="Çiqiş" aria-label="Tizimdan çiqiş"><LogOut size={17} strokeWidth={1.8} /></button>
        </div>
      </header>
      {profileOpen && <ProfileDialog roleLabel="Imtihonçi" onClose={() => setProfileOpen(false)} onLogout={signOut} />}
      <main className="tp-main tp-xmain"><ExaminerDashboard /></main>
    </div>
  </div>;
}
