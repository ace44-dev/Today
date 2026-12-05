import { useSyncExternalStore } from 'react';
import { getResultsState, subscribeResults } from './resultsStore';

export const useResults = () => useSyncExternalStore(subscribeResults, getResultsState);
