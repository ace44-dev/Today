import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import AvatarFace from './AvatarFace';
import FilialSwitch from './FilialSwitch';

/**
 * Yon paneldagi foydalanuvchi bloki: ismni bosganda shu panelning profil sahifasi ochiladi
 * (`profile` yo'li panel ildiziga nisbatan). Chiqish belgisi ham joyida qoladi.
 */
export default function UserBlock({ name, roleLabel, onLogout }: { name: string; roleLabel: string; onLogout: () => void }) {
  return (
    <>
    <FilialSwitch />
    <div className="mg-user">
      <Link to="profile" className="mg-user-link" title="Profil" aria-label={`Profil: ${name}`}>
        <div className="mg-avatar"><AvatarFace fallback={(name || 'A').charAt(0).toUpperCase()} /></div>
        <div>
          <b>{name}</b>
          <small>{roleLabel}</small>
        </div>
      </Link>
      <button type="button" title="Çiqiş" aria-label="Çiqiş" className="mg-user-exit" onClick={onLogout}>
        <LogOut size={18} />
      </button>
    </div>
    </>
  );
}
