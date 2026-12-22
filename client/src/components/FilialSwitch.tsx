import { useEffect, useState } from 'react';
import { MapPin } from 'lucide-react';
import { getAdminUser } from '../services/auth';
import { getMyFilials, type FilialLite } from '../services/filialApi';
import { getActiveFilial, setActiveFilial } from '../services/filialStore';

/** Hamma filialni ko'radigan, lekin tanlov kerak bo'lmagan markaziy rollar (ombor, nashriyot, savol tuzuvchi). */
const NO_SWITCH_ROLES = ['warehouse', 'publisher', 'author', 'tablet'];

/**
 * Yon paneldagi filial bloki: bitta filialdagi xodimga filial nomi ko'rsatiladi, bir nechta filiali bor foydalanuvchiga
 * (superadmin, yurist) tanlagich chiqadi. Tanlov saqlanadi va barcha so'rovlarga `X-Filial` sarlavhasi bilan qo'shiladi.
 */
export default function FilialSwitch() {
  const role = getAdminUser()?.role;
  const [filials, setFilials] = useState<FilialLite[] | null>(null);
  const [active, setActive] = useState(() => getActiveFilial() ?? 'all');

  useEffect(() => {
    if (!role || NO_SWITCH_ROLES.includes(role)) return;
    let alive = true;
    getMyFilials()
      .then((list) => {
        if (!alive) return;
        setFilials(list);
        // Eskirgan tanlov (masalan, filial o'chirilgan) so'rovlarni 403 bilan buzmasligi uchun tozalanadi.
        const saved = getActiveFilial();
        if (saved && saved !== 'all' && !list.some((item) => String(item.id) === saved)) {
          setActiveFilial(null);
          setActive('all');
        }
      })
      .catch(() => alive && setFilials([]));
    return () => {
      alive = false;
    };
  }, [role]);

  if (!role || NO_SWITCH_ROLES.includes(role) || !filials || filials.length === 0) return null;

  if (filials.length === 1) {
    return (
      <div className="mg-filial" title={`Filial: ${filials[0].name}`}>
        <MapPin size={16} aria-hidden />
        <span>{filials[0].name}</span>
      </div>
    );
  }

  // Superadmin, yurist va HR uchun chap chetdagi `FilialRail` tanlaydi; bu yerda faqat joriy tanlov ko'rsatiladi.
  if (role === 'superadmin' || role === 'yurist' || role === 'hr') {
    const current = filials.find((item) => String(item.id) === active);
    return (
      <div className="mg-filial" title="Joriy filial">
        <MapPin size={16} aria-hidden />
        <span>{current ? current.name : 'Barcha filiallar'}</span>
      </div>
    );
  }

  const change = (value: string) => {
    setActiveFilial(value === 'all' ? null : value);
    setActive(value);
    // Sahifalar ma'lumotni ochilganda yuklaydi: yangi filial bilan qayta yuklash eng ishonchli yo'l.
    window.location.reload();
  };

  return (
    <label className="mg-filial mg-filial-select" title="Filial">
      <MapPin size={16} aria-hidden />
      <select aria-label="Filial" value={active} onChange={(event) => change(event.target.value)}>
        <option value="all">Barcha filiallar</option>
        {filials.map((item) => (
          <option key={item.id} value={String(item.id)}>{item.name}</option>
        ))}
      </select>
    </label>
  );
}
