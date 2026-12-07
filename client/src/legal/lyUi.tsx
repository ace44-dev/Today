import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export type Tone = "neutral" | "accent" | "warn" | "bad" | "ok";

export function LyBadge({ tone = "neutral", dot, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={`ly-badge${tone === "neutral" ? "" : ` ly-badge--${tone}`}`}>
      {dot && <i aria-hidden="true" />}
      {children}
    </span>
  );
}

export function LyPageHead({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="ly-page-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className="ly-actions">{actions}</div>}
    </header>
  );
}

export function LyEmpty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="ly-empty">
      {icon}
      <b>{title}</b>
      <p>{text}</p>
    </div>
  );
}

/** O'ng tomondan chiquvchi panel: Esc bilan yopiladi, fokus ichida qoladi, sahifa aylanmaydi. */
export function LyDrawer({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  return (
    <div className="ly-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="ly-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ly-drawer-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button ref={closeRef} type="button" className="ly-icon-btn" aria-label="Yopish" onClick={onClose}><X size={18} strokeWidth={1.75} /></button>
        </div>
        <div className="ly-drawer-body">{children}</div>
      </aside>
    </div>
  );
}
