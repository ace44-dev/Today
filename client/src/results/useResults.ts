import { useEffect, useSyncExternalStore } from 'react';
import { getResultsState, refreshResults, subscribeResults } from './resultsStore';

/** Natijalar: sahifa ochilganda va oynaga qaytilganda serverdan yangilanadi. */
export function useResults() {
  useEffect(() => {
    void refreshResults();
    const onFocus = () => void refreshResults();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  return useSyncExternalStore(subscribeResults, getResultsState);
}
