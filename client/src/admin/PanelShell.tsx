import { getUserRole, isManagerRole } from '../services/auth';
import AdminLayout from './AdminLayout';
import ManagerLayout from './ManagerLayout';

/** Rolga qarab panel qobig'ini tanlaydi: menejer — o'z paneli, qolganlar — umumiy. */
export default function PanelShell() {
  return isManagerRole(getUserRole()) ? <ManagerLayout /> : <AdminLayout />;
}
