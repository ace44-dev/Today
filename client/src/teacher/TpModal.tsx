import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import './tp.css';

/** Yengil modal oyna: Esc va fon bosilganda yopiladi, ochilganda birinchi maydonga fokus beradi. */
export default function TpModal({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return <div className="tp-modal-back" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialog} className={`tp-modal ${wide ? 'is-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <header className="tp-modal-head"><h2>{title}</h2><button type="button" className="tp-icon-btn" aria-label="Yopish" onClick={onClose}><X size={18} /></button></header>
      {children}
    </div>
  </div>;
}
