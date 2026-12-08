import { useEffect, useSyncExternalStore } from 'react';
import { getLegalState, refreshLegal, subscribeLegal } from './legalStore';

/** Shikoyatlar ro'yxati: sahifa ochilganda va oynaga qaytilganda serverdan yangilanadi. */
export function useLegal() {
  useEffect(() => {
    void refreshLegal();
    const onFocus = () => void refreshLegal();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  return useSyncExternalStore(subscribeLegal, getLegalState);
}
