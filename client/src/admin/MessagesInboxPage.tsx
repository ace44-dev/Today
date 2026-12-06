import { getAdminUser } from '../services/auth';
import MessagesWorkspace from '../messages/MessagesWorkspace';
import type { ThreadKind } from '../messages/messagesStore';
import '../teacher/teacher-results.css';

const ROLE_LABEL = { superadmin: 'Superadmin', manager: 'Menejer', yurist: 'Yurist' } as const;

export default function MessagesInboxPage() {
  const user = getAdminUser();
  const role = user?.role;
  // Yurist faqat yuridik murojaatlarni, admin/menejer umumiy va apellyatsiyalarni (admin yuridikni ham) ko'radi.
  const kinds: ThreadKind[] = role === 'yurist' ? ['legal'] : role === 'superadmin' ? ['general', 'appeal', 'legal'] : ['general', 'appeal'];
  const label = role && role in ROLE_LABEL ? ROLE_LABEL[role as keyof typeof ROLE_LABEL] : 'Xodim';
  return <div className="results-page">
    <header>
      <h1>{role === 'yurist' ? 'Yuridik murojaatlar' : 'Xabarlar'}</h1>
      <p>{role === 'yurist' ? 'O‘qituvchilarning yuridik bo‘limga murojaatlari.' : 'O‘qituvchilar murojaatlari va apellyatsiyalar bo‘yicha yozishmalar.'}</p>
    </header>
    <MessagesWorkspace side="staff" viewerName={user?.fullName ?? label} viewerRoleLabel={label} visibleKinds={kinds} canClose />
  </div>;
}
