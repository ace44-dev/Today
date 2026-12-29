import { useEffect, useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { filialColor, filialInitials } from '../lib/filialBadge';
import { isGlobalPage } from '../lib/globalPages';
import { getAdminToken, getAdminUser } from '../services/auth';
import { getMyFilials, type FilialLite } from '../services/filialApi';
import { getActiveFilial, setActiveFilial } from '../services/filialStore';
import { getStudentTransfers } from '../services/studentTransfersApi';
import { panelPath } from '../services/subdomains';
import './filial-rail.css';

const RAIL_ROLES = ['superadmin', 'yurist', 'hr'];
/** Kirish va Telegram sahifalarida panel emas, shuning uchun filial ustuni chiqmaydi (eski sessiya qolgan bo'lsa ham). */
const NO_RAIL_PATH = /^\/(?:login|telegram)(?:\/|$)/;
/** Panel subdomeni (superadmin., hr., yurist. ...): u yerda hamma sahifa panel. */
const PANEL_HOST = /^(?:superadmin|manager|admin|qabul|teacher|publisher|examiner|warehouse|branch|yurist|accountant|hr|support|author|sotuv)\./i;
/** Asosiy saytda (todaytalim.uz) faqat shu yo'llar panel; qolgani ochiq sayt (bosh sahifa, /kurs, /vakansiya) — ustun chiqmaydi. */
const PANEL_PATH = /^\/(?:admin|hr|yurist|accountant|support|sotuv|author|teacher|publisher|warehouse|branch|examiner|tablet)(?:\/|$)/;
const isPanelPage = (pathname: string) => PANEL_HOST.test(window.location.hostname) || PANEL_PATH.test(pathname);

/**
 * Chap chetdagi filial ustuni: superadmin va bir nechta filialga biriktirilgan yurist uchun.
 * "Hammasi" umumiy ko'rinish, har filial alohida belgi (ustida kutilayotgan ko'chirish so'rovlari soni),
 * "+" superadminni yangi filial qo'shishga olib boradi. Bitta filialdagi xodimga ustun chiqmaydi.
 */
export default function FilialRail() {
  const location = useLocation();
  const navigate = useNavigate();
  const role = getAdminToken() ? getAdminUser()?.role : undefined;
  const eligible = Boolean(role && RAIL_ROLES.includes(role)) && !NO_RAIL_PATH.test(location.pathname) && isPanelPage(location.pathname);
  const [filials, setFilials] = useState<FilialLite[]>([]);
  const [pending, setPending] = useState<Record<number, number>>({});
  const [active, setActive] = useState(() => getActiveFilial() ?? 'all');

  useEffect(() => {
    if (!eligible) {
      setFilials([]);
      return;
    }
    let alive = true;
    getMyFilials().then((list) => alive && setFilials(list)).catch(() => alive && setFilials([]));
    // Ko'chirish so'rovlarini faqat Yoshulli va menejer ko'radi (server ham shunday); boshqalarga ustun faqat filial tanlaydi.
    if (role !== 'superadmin' && role !== 'manager') return () => { alive = false; };
    getStudentTransfers('incoming')
      .then((rows) => {
        if (!alive) return;
        const counts: Record<number, number> = {};
        for (const row of rows) if (row.status === 'pending') counts[row.toFilialId] = (counts[row.toFilialId] ?? 0) + 1;
        setPending(counts);
      })
      .catch(() => undefined);
    return () => { alive = false; };
    // Sahifa almashganda qayta yuklanadi: yangi so'rov yoki yangi filial ustunda ko'rinadi.
  }, [eligible, role, location.pathname]);

  const visible = eligible && filials.length > 1;
  useEffect(() => {
    document.documentElement.classList.toggle('has-filial-rail', visible);
    return () => document.documentElement.classList.remove('has-filial-rail');
  }, [visible]);

  if (!visible) return null;

  const choose = (value: string) => {
    if (value === active) return;
    setActiveFilial(value === 'all' ? null : value);
    setActive(value);
    // Sahifalar ma'lumotni ochilganda yuklaydi: yangi filial bilan qayta yuklash eng ishonchli yo'l.
    window.location.reload();
  };

  return (
    <nav className={`filial-rail${isGlobalPage(location.pathname) ? ' is-global' : ''}`} aria-label="Filiallar" title={isGlobalPage(location.pathname) ? 'Bu bo‘lim umumiy: filial tanlovi unga ta’sir qilmaydi' : undefined}>
      {(role === 'superadmin' || role === 'hr') && (
        <button type="button" className={`filial-rail-item filial-rail-all${active === 'all' ? ' is-active' : ''}`} title="Barcha filiallar" aria-label="Barcha filiallar" aria-pressed={active === 'all'} onClick={() => choose('all')}>
          <Layers size={20} />
        </button>
      )}
      {filials.map((item) => {
        const on = active === String(item.id);
        return (
          <button
            key={item.id}
            type="button"
            className={`filial-rail-item${on ? ' is-active' : ''}`}
            style={{ ['--rail-color' as string]: filialColor(item.id) }}
            title={item.name}
            aria-label={item.name}
            aria-pressed={on}
            onClick={() => choose(String(item.id))}
          >
            {filialInitials(item.name)}
            {(pending[item.id] ?? 0) > 0 && <span className="filial-rail-badge" aria-label={`${pending[item.id]} ta kutilayotgan so‘rov`}>{pending[item.id]}</span>}
          </button>
        );
      })}
      {role === 'superadmin' && (
        <button type="button" className="filial-rail-item filial-rail-add" title="Filial qo‘şiş" aria-label="Filial qo‘şiş" onClick={() => navigate(panelPath('/admin/lists'))}>
          <Plus size={20} />
        </button>
      )}
    </nav>
  );
}
