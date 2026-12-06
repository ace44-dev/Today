import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { getTeacherDashboard, type TeacherDashboardData } from '../services/teacherApi';
import { teacherRoute } from './teacherRoutes';
import { EmptyState } from './TeacherGroupsPage';
import { LAST_GROUP_KEY } from './lastGroup';
import './tp.css';

/** "Jurnal" bo'limi: oxirgi ochilgan guruh jurnaliga to'g'ridan-to'g'ri o'tadi (guruhni jurnalning o'zida almashtirish mumkin). */
export default function TeacherGroupPicker() {
  const [data, setData] = useState<TeacherDashboardData | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { getTeacherDashboard().then(setData).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Ma’lumotlarni yuklab bo‘lmadi.')); }, []);

  if (error) return <p className="tp-alert" role="alert">{error}</p>;
  if (!data) return <div className="tp-skeleton-list" aria-busy="true"><i /><i /><i /></div>;
  if (!data.groups.length) return <EmptyState title="Guruhlar hali biriktirilmagan" description="Jurnal ko‘rinishi uchun menejer sizga guruh va o‘quvchilarni biriktirishi kerak." />;
  const last = Number(localStorage.getItem(LAST_GROUP_KEY));
  const target = data.groups.find((group) => group.id === last) ?? data.groups[0];
  return <Navigate to={teacherRoute(`/teacher/groups/${target.id}`)} replace />;
}
