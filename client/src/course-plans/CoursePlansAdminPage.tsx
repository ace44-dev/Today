import { getAdminUser } from '../services/auth';
import CoursePlansPage from './CoursePlansPage';

/** Admin panelida: superadmin va examiner tahrirlaydi, menejer faqat ko'radi. */
export default function CoursePlansAdminPage() {
  const role = getAdminUser()?.role;
  return <CoursePlansPage readOnly={role !== 'superadmin' && role !== 'examiner'} />;
}
