import { getAdminUser } from '../services/auth';
import { Dialog } from '../admin/ui';
import { ProfileView } from './ProfileView';

/** Sahifasi yo'q panellar (imtihonchi) uchun oyna ko'rinishidagi profil. */
export default function ProfileDialog({ roleLabel, onClose, onLogout }: { roleLabel: string; onClose: () => void; onLogout: () => void }) {
  return (
    <Dialog title="Profil" description={`${getAdminUser()?.fullName ?? ''} · ${roleLabel}`} onClose={onClose} wide>
      <ProfileView roleLabel={roleLabel} onLogout={onLogout} />
    </Dialog>
  );
}
