import { getAdminUser } from '../services/auth';
import CoursePlansPage from './CoursePlansPage';

/** Admin panelida: imtihonchi va Yoshulli mavzu kiritadi; menejer va bosh o'qituvchi faqat ko'radi. */
export default function CoursePlansAdminPage() {
  const role = getAdminUser()?.role;
  return <CoursePlansPage readOnly={role !== 'superadmin' && role !== 'examiner'} />;
}
