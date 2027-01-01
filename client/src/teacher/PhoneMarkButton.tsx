import { useEffect, useRef, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { setTeacherPhoneReason, type PhoneMark, type PhoneReason } from '../services/teacherApi';

const REASONS: Array<{ value: PhoneReason; label: string }> = [
  { value: 'no_phone', label: 'Telefoni yöq' },
  { value: 'not_brought', label: 'Bugun olib kelmagan' },
  { value: 'sent', label: 'Qutiga yuborildi' },
];
const LABEL: Record<PhoneReason, string> = { no_phone: 'Telefoni yöq', not_brought: 'Olib kelmagan', sent: 'Qutiga ketdi' };

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('sv-SE', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });

/**
 * Telefon qutisi belgisi. Topshirgan o'quvchida faqat yashil belgi (o'qituvchi tegmaydi),
 * topshirmaganda "Telefon?" — bosilsa sababni tanlaydi. Kelmagan o'quvchida ko'rinmaydi.
 */
export default function PhoneMarkButton({ groupId, studentId, absent, phone, onChange, compact = false }: {
  groupId: number; studentId: number; absent: boolean; phone: PhoneMark | null | undefined;
  onChange: (next: PhoneMark) => void; compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  if (!phone || absent || phone.state === 'skip') return null;
  if (phone.state === 'handed') {
    return <span className="tp-phone is-handed" title="Telefonini qutiga topşirdi">
      <Smartphone size={13} aria-hidden />{compact ? '' : ' '}{phone.handedAt ? timeOf(phone.handedAt) : 'Topşirdi'}
    </span>;
  }

  async function choose(reason: PhoneReason | null) {
    setBusy(true); setError('');
    try { onChange(await setTeacherPhoneReason(groupId, studentId, reason)); setOpen(false); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Saqlab bölmadi.'); }
    finally { setBusy(false); }
  }

  const state = phone.state;
  return <span className="tp-phone-wrap" ref={box}>
    <button type="button" className={`tp-phone is-${state}`} aria-haspopup="menu" aria-expanded={open} disabled={busy}
      onClick={() => setOpen((value) => !value)} title="Telefon qutiga topşirilmagan">
      <Smartphone size={13} aria-hidden /> {state === 'check' ? 'Telefon?' : LABEL[state]}
    </button>
    {open && <span className="tp-phone-menu" role="menu">
      <small>Nega topşirmadi?</small>
      {REASONS.map((option) => <button key={option.value} type="button" role="menuitem" className={state === option.value ? 'is-on' : ''}
        disabled={busy} onClick={() => void choose(option.value)}>{option.label}</button>)}
      {state !== 'check' && <button type="button" role="menuitem" className="is-clear" disabled={busy} onClick={() => void choose(null)}>Belgini olib taşlaş</button>}
      {error && <em role="alert">{error}</em>}
    </span>}
  </span>;
}
