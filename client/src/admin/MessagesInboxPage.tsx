import { getAdminUser } from '../services/auth';
import MessagesWorkspace from '../messages/MessagesWorkspace';
import type { ThreadKind } from '../messages/messagesStore';
import '../teacher/teacher-results.css';
import { MessageSquare } from 'lucide-react';
import { PageHeader } from './ui';

const ROLE_LABEL = { superadmin: 'Superadmin', manager: 'Menejer', yurist: 'Yurist' } as const;

export default function MessagesInboxPage() {
  const user = getAdminUser();
  const role = user?.role;
  // Yurist faqat yuridik murojaatlarni, admin/menejer umumiy va apellyatsiyalarni (admin yuridikni ham) ko'radi.
  const kinds: ThreadKind[] = role === 'yurist' ? ['legal'] : role === 'superadmin' ? ['general', 'appeal', 'legal'] : ['general', 'appeal'];
  const label = role && role in ROLE_LABEL ? ROLE_LABEL[role as keyof typeof ROLE_LABEL] : 'Xodim';
  return <div className="results-page">
    {role === 'yurist' ? (
      <header>
        <h1>Yuridik murojaatlar</h1>
        <p>O‘qituvchilarning yuridik bo‘limga murojaatlari.</p>
      </header>
    ) : (
      <PageHeader icon={<MessageSquare size={24} />} title="Xabarlar" description="O‘qituvchilar murojaatlari va apellyatsiyalar bo‘yicha yozishmalar." />
    )}
    <MessagesWorkspace side="staff" viewerName={user?.fullName ?? label} viewerRoleLabel={label} visibleKinds={kinds} canClose />
  </div>;
}
