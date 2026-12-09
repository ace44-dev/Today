import { useEffect, useSyncExternalStore } from 'react';
import { getMessagesState, refreshMessages, subscribeMessages } from './messagesStore';

/** Suhbatlar: ochilganda, oynaga qaytilganda va har 20 soniyada serverdan yangilanadi. */
export function useMessages() {
  useEffect(() => {
    void refreshMessages();
    const onFocus = () => void refreshMessages();
    window.addEventListener('focus', onFocus);
    const timer = window.setInterval(onFocus, 20_000);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(timer);
    };
  }, []);
  return useSyncExternalStore(subscribeMessages, getMessagesState);
}
