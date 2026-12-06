import { LogOut, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { getAdminUser, logoutAdmin } from '../services/auth';
import NotificationBell from '../components/NotificationBell';
import { moduleUrl } from '../services/subdomains';
import ExaminerDashboard from './ExaminerDashboard';
import './examiner-shell.css';

export default function ExaminerLayout() {
  const navigate = useNavigate();
  const user = getAdminUser();
  const fullName = user?.fullName ?? 'Imtihonchi';
  const initials = fullName.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase();

  function signOut() {
    logoutAdmin();
    navigate('/login', { replace: true });
  }

  return <div className="examiner-app">
    <header className="examiner-app-header">
      <a className="examiner-app-brand" href="/">
        <span className="examiner-app-mark"><ShieldCheck size={21} /></span>
        <span><strong>TODAY <i>TA’LIM</i></strong><small>IMTIHON MARKAZI</small></span>
      </a>
      <div className="examiner-app-user"><NotificationBell tasksHref={moduleUrl('superadmin', '/tasks')} /><span className="examiner-app-avatar">{initials}</span><span><strong>{fullName}</strong><small>Imtihonchi</small></span><button type="button" onClick={signOut} aria-label="Tizimdan chiqish"><LogOut size={17} /></button></div>
    </header>
    <main className="examiner-app-main"><ExaminerDashboard /></main>
  </div>;
}
