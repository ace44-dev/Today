import { useSyncExternalStore } from 'react';
import { getCollectionState, subscribeCollection } from './collectionStore';

/** Ma'lumot `useLegal()` orqali yuklanadi; bu hook faqat uni shikoyat id'si bo'yicha beradi. */
export const useCollection = () => useSyncExternalStore(subscribeCollection, getCollectionState);
