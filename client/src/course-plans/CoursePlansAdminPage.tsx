import { getAdminUser } from '../services/auth';
import CoursePlansPage from './CoursePlansPage';

/** Admin panelida: superadmin tahrirlaydi, menejer faqat ko'radi. */
export default function CoursePlansAdminPage() {
  return <CoursePlansPage readOnly={getAdminUser()?.role !== 'superadmin'} />;
}
