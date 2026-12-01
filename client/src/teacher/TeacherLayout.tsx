import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpenCheck, LogOut } from 'lucide-react';
import { logoutAdmin } from '../services/auth';
import { teacherRoute } from './teacherRoutes';
import './teacher.css';

export default function TeacherLayout() {
  const navigate = useNavigate();
  return <div className="teacher-shell">
    <header className="teacher-topbar"><NavLink to={teacherRoute('/teacher')} className="teacher-brand"><span><BookOpenCheck size={20} /></span><div><small>ROZIY MAKTABI · TODAY</small><strong>O‘qituvchi paneli</strong></div></NavLink><div className="teacher-top-actions"><span className="teacher-role-badge">USTOZ</span><button type="button" onClick={() => { logoutAdmin(); navigate('/login', { replace: true }); }}><LogOut size={16} /> Chiqish</button></div></header>
    <main className="teacher-main"><Outlet /></main>
    <footer className="teacher-footer">Dars, rivojlanish va natija</footer>
  </div>;
}
