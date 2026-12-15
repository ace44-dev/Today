import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Yon menyudagi yig'iladigan guruh (mg- qobig'i). Ochiq/yopiq holati xotirada saqlanadi;
 * faol sahifa shu guruhda bo'lsa, guruh o'zi ochiladi. Ochilish animatsiyasi manager-glass.css da.
 */
export default function NavGroup({ id, title, hasActive, defaultOpen = false, children }: {
  id: string; title: string; hasActive: boolean; defaultOpen?: boolean; children: ReactNode;
}) {
  const key = `mg-nav-${id}`;
  const [open, setOpen] = useState(() => {
    const saved = localStorage.getItem(key);
    return saved === null ? defaultOpen || hasActive : saved === '1';
  });
  // Boshqa guruhdan shu guruh sahifasiga o'tilganda ochiladi.
  useEffect(() => { if (hasActive) setOpen(true); }, [hasActive]);

  return (
    <div className={`mg-nav-group${open ? '' : ' is-closed'}`}>
      <button
        type="button"
        className="mg-nav-title mg-nav-toggle"
        aria-expanded={open}
        onClick={() => setOpen((value) => { localStorage.setItem(key, value ? '0' : '1'); return !value; })}
      >
        <span>{title}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {children}
    </div>
  );
}
