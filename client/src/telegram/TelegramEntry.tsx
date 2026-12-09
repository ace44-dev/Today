import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Hash, Mail, Phone, UserRound } from 'lucide-react';
import { isTeacherLoggedIn, loginAdmin, logoutAdmin } from '../services/auth';
import { isStudentLoggedIn, loginStudent } from '../student/studentApi';
import { clearSignedOut, markSignedOut, telegramTeacherLogin, wasSignedOut } from './telegramApi';
import MobileLogin from './mobile/MobileLogin';
import { classifyIdentity } from './mobile/identity';
import { telegram } from './mobile/telegramChrome';
import { Loading } from './mobile/ui';
import './mobile/mobile.css';

const TEACHER_PATH = '/telegram/teacher';
const STUDENT_PATH = '/telegram/student';
const ICONS = { empty: UserRound, email: Mail, phone: Phone, code: Hash } as const;

/**
 * Telegram mini-ilovaning yagona kirish nuqtasi (`/telegram`).
 * Sessiya bor yoki bot o'qituvchini taniydigan bo'lsa — to'g'ridan-to'g'ri kabinetga o'tadi;
 * aks holda bitta ekranda email, telefon yoki o'quvchi kodi bilan kiriladi.
 */
export default function TelegramEntry() {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [identity, setIdentity] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const go = (path: string) => { if (alive) navigate(path, { replace: true }); };
    (async () => {
      if (isTeacherLoggedIn()) return go(TEACHER_PATH);
      if (isStudentLoggedIn()) return go(STUDENT_PATH);
      const initData = telegram()?.initData;
      if (initData && !wasSignedOut()) {
        try {
          const result = await telegramTeacherLogin(initData);
          if (result.linked) return go(TEACHER_PATH);
        } catch { /* bot tanimadi — oddiy kirishga o'tamiz */ }
      }
      if (alive) setChecking(false);
    })();
    return () => { alive = false; };
  }, [navigate]);

  async function submit() {
    const kind = classifyIdentity(identity);
    if (kind === 'empty' || !password) { setError('Email, telefon yoki kodni va parolni kiriting.'); return; }
    setBusy(true); setError('');
    try {
      if (kind === 'code') {
        await loginStudent(identity.trim(), password);
        markSignedOut(); // o'quvchi kirgan qurilmada bot orqali o'qituvchi paneli o'zi ochilmasin
        navigate(STUDENT_PATH, { replace: true });
      } else {
        const result = await loginAdmin(identity, password);
        if (result.user.role !== 'teacher') {
          logoutAdmin();
          setError('Bu ilova o‘qituvchi va o‘quvchilar uchun. Boshqa hisoblar veb-panel orqali kiradi.');
          return;
        }
        clearSignedOut();
        navigate(TEACHER_PATH, { replace: true });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Kirishda xatolik.');
    } finally { setBusy(false); }
  }

  if (checking) return <main className="m-app m-login"><Loading /></main>;

  const kind = classifyIdentity(identity);
  const Icon = ICONS[kind];
  return <MobileLogin
    title="Xush kelibsiz" subtitle="O‘qituvchi va o‘quvchilar uchun bitta kirish."
    identifier={{
      label: 'Email, telefon yoki kod', placeholder: 'ism@today.uz', icon: <Icon size={20} />,
      value: identity, onChange: setIdentity, inputMode: 'text', autoComplete: 'username',
    }}
    password={password} onPassword={setPassword} busy={busy} error={error} onSubmit={() => void submit()}
    hint="O‘quvchi kodi va parolini o‘qituvchingizdan oling" restoreChrome="#f4f5f8" />;
}
