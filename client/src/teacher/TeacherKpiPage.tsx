import { Navigate } from 'react-router-dom';
import { teacherRoute } from './teacherRoutes';

/** KPI endi profil sahifasida; eski manzil profilga yo'naltiradi. */
export default function TeacherKpiPage() {
  return <Navigate to={teacherRoute('/teacher/profile')} replace />;
}
