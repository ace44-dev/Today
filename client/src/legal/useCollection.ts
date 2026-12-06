import { useSyncExternalStore } from 'react';
import { getCollectionState, subscribeCollection } from './collectionStore';

export const useCollection = () => useSyncExternalStore(subscribeCollection, getCollectionState);
