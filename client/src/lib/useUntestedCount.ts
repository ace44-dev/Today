import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getStudentStats } from '../services/api';

/** Yon menyudagi "Imtihonsiz qolganlar" belgisi uchun soni; sahifa almashganda yangilanadi. */
export function useUntestedCount(enabled: boolean) {
  const { pathname } = useLocation();
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    getStudentStats().then((stats) => alive && setCount(stats.untested ?? 0)).catch(() => undefined);
    return () => { alive = false; };
  }, [enabled, pathname]);
  return count;
}
