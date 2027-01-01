import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import './mobile.css';

/** Ekran sarlavhasi: kichik izoh + katta nom + profil avatari. */
export function ScreenHeader({ eyebrow, title, initials, onProfile, aside }: { eyebrow?: string; title: string; initials?: string; onProfile?: () => void; aside?: ReactNode }) {
  return <header className="m-header">
    <div><p>{eyebrow}</p><h1>{title}</h1></div>
    {aside}
    {onProfile && <button type="button" className="m-avatar" onClick={onProfile} aria-label="Profil">{initials}</button>}
  </header>;
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return <section className="m-section"><h2><span>{title}</span>{aside}</h2>{children}</section>;
}

export function List({ children }: { children: ReactNode }) {
  return <ul className="m-list">{children}</ul>;
}

type RowProps = { title: string; meta?: ReactNode; lead?: ReactNode; after?: ReactNode; trail?: ReactNode; chevron?: boolean; muted?: boolean; disabled?: boolean; onClick?: () => void };
/** Ro'yxat qatori. `after` bosiladigan maydon ichida, `trail` esa undan tashqarida (alohida tugma) turadi. */
export function Row({ title, meta, lead, after, trail, chevron, muted, disabled, onClick }: RowProps) {
  const body = <>
    {lead}
    <span className="m-row-main"><b>{title}</b>{meta && <small>{meta}</small>}</span>
    {after}
  </>;
  return <li className={`m-row ${muted ? 'is-muted' : ''}`}>
    {onClick ? <button type="button" className="m-row-hit" disabled={disabled} onClick={onClick}>{body}{chevron && !trail && <ChevronRight size={18} className="m-chev" />}</button> : <div className="m-row-hit">{body}</div>}
    {trail}
  </li>;
}

export function Empty({ title, text }: { title: string; text?: string }) {
  return <div className="m-empty"><strong>{title}</strong>{text && <p>{text}</p>}</div>;
}

export function Loading({ text = 'Yuklanmoqda' }: { text?: string }) {
  return <div className="m-loading" role="status"><span className="m-spinner" />{text}</div>;
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error' | 'success'; children: ReactNode }) {
  return <p className={`m-notice is-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>;
}

/** Pastdan chiqadigan varaq: Escape, fonni bosish va tashqi skrollni bloklash bilan. */
export function Sheet({ title, subtitle, onClose, children, footer }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previous; };
  }, [onClose]);
  return <div className="m-sheet-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="m-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
      <span className="m-sheet-grip" aria-hidden />
      <header><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button type="button" className="m-sheet-close" onClick={onClose} aria-label="Yopiş">✕</button></header>
      <div className="m-sheet-body">{children}</div>
      {footer && <footer>{footer}</footer>}
    </div>
  </div>;
}

/** `window.confirm` o'rniga: Telegram ichki brauzerlarida ishonchli ishlaydigan tasdiqlash varag'i. */
export function ConfirmSheet({ title, text, confirmLabel, danger = false, onConfirm, onCancel }: { title: string; text: string; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void }) {
  return <Sheet title={title} onClose={onCancel} footer={<>
    <button type="button" className="m-btn is-soft" onClick={onCancel}>Bekor qiliş</button>
    <button type="button" className={`m-btn ${danger ? 'is-danger' : ''}`} onClick={onConfirm}>{confirmLabel}</button>
  </>}>
    <p className="m-confirm-text">{text}</p>
  </Sheet>;
}

/** `center` — menyu o'rtasidagi ko'tarilgan asosiy tugma (masalan, o'quvchining QR skaneri). */
export function TabBar({ tabs, active, onChange, center }: { tabs: { id: string; label: string; icon: ReactNode; badge?: number }[]; active: string; onChange: (id: string) => void; center?: ReactNode }) {
  const middle = Math.ceil(tabs.length / 2);
  return <nav className={`m-tabbar ${center ? 'has-center' : ''}`} aria-label="Asosiy bölimlar">
    {tabs.map((tab, index) => [index === middle && center ? <span key="center" className="m-tab-center">{center}</span> : null, <button key={tab.id} type="button" className={active === tab.id ? 'is-on' : ''} aria-current={active === tab.id ? 'page' : undefined} onClick={() => onChange(tab.id)}>
      <span className="m-tab-icon">{tab.icon}{tab.badge ? <i aria-label={`${tab.badge} ta yangi`}>{tab.badge > 9 ? '9+' : tab.badge}</i> : null}</span>
      <span>{tab.label}</span>
    </button>])}
  </nav>;
}

/** Bir ekran ichida ikki-uch ko'rinish orasida almashtirgich. */
export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (id: T) => void; options: { id: T; label: string }[] }) {
  return <div className="m-seg" role="tablist">
    {options.map((option) => <button key={option.id} type="button" role="tab" aria-selected={value === option.id} className={value === option.id ? 'is-on' : ''} onClick={() => onChange(option.id)}>{option.label}</button>)}
  </div>;
}
