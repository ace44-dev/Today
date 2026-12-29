import { useEffect, useState } from 'react';
import { filialColor, filialInitials } from '../lib/filialBadge';
import { getAdminToken, getAdminUser } from '../services/auth';
import { getMyFilials, type FilialLite } from '../services/filialApi';
import { getActiveFilial } from '../services/filialStore';

let cache: Promise<FilialLite[]> | null = null;

/**
 * Qator yonidagi kichik filial belgisi (U, Sh). Faqat "Barcha filiallar" rejimida va bir nechta filiali bor
 * foydalanuvchiga ko'rinadi, aks holda hech narsa chizilmaydi: bitta filial tanlanganda hammasi baribir shu filialniki.
 */
export default function FilialTag({ id }: { id?: number | null }) {
  const [filials, setFilials] = useState<FilialLite[] | null>(null);
  const role = getAdminToken() ? getAdminUser()?.role : undefined;
  const allMode = (getActiveFilial() ?? 'all') === 'all';
  const wanted = Boolean(id && allMode && (role === 'superadmin' || role === 'yurist'));

  useEffect(() => {
    if (!wanted) return;
    let alive = true;
    cache ??= getMyFilials().catch(() => { cache = null; return []; });
    void cache.then((list) => alive && setFilials(list));
    return () => { alive = false; };
  }, [wanted]);

  if (!wanted || !filials || filials.length < 2) return null;
  const filial = filials.find((item) => item.id === id);
  if (!filial) return null;
  return (
    <span
      className="mr-1.5 inline-grid h-5 min-w-5 place-items-center rounded px-1 align-middle text-[10px] font-bold text-white"
      style={{ background: filialColor(filial.id) }}
      title={`Filial: ${filial.name}`}
      aria-label={`Filial: ${filial.name}`}
    >
      {filialInitials(filial.name)}
    </span>
  );
}

/** Filial nomi oçiq matn bilan (masalan "Şovot"). Ro'yxatlarda alohida ustun uçun; filial topilmasa "—". */
export function FilialName({ id }: { id?: number | null }) {
  const [filials, setFilials] = useState<FilialLite[] | null>(null);
  useEffect(() => {
    let alive = true;
    cache ??= getMyFilials().catch(() => { cache = null; return []; });
    void cache.then((list) => alive && setFilials(list));
    return () => { alive = false; };
  }, []);
  const name = id ? filials?.find((item) => item.id === id)?.name : undefined;
  return <span className="whitespace-nowrap text-gray-700">{name ?? "—"}</span>;
}
