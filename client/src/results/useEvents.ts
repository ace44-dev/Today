import { useEffect, useSyncExternalStore } from 'react';
import { getEventsState, refreshEvents, subscribeEvents } from './eventsStore';

/** Tadbirlar: sahifa ochilganda va oynaga qaytilganda serverdan yangilanadi. */
export function useEvents() {
  useEffect(() => {
    void refreshEvents();
    const onFocus = () => void refreshEvents();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  return useSyncExternalStore(subscribeEvents, getEventsState);
}
