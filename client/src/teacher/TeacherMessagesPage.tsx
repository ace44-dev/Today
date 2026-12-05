import { getAdminUser } from '../services/auth';
import MessagesWorkspace from '../messages/MessagesWorkspace';
import './teacher-results.css';

export default function TeacherMessagesPage() {
  const user = getAdminUser();
  return <div className="teacher-workspace-page results-page">
    <header className="teacher-page-heading">
      <div>
        <span className="teacher-page-eyebrow">O‘qituvchi ish joyi</span>
        <h1>Xabarlar</h1>
        <p>Administratsiya bilan yozishmalar, apellyatsiyalar va yuridik bo‘limga murojaatlar.</p>
      </div>
    </header>
    <MessagesWorkspace side="teacher" teacherId={user?.id ?? 0} viewerName={user?.fullName ?? 'O‘qituvchi'} viewerRoleLabel="O‘qituvchi" visibleKinds={['general', 'appeal', 'legal']} creatableKinds={['general', 'legal']} />
  </div>;
}
