import { useSyncExternalStore } from 'react';
import { getLegalState, subscribeLegal } from './legalStore';

export const useLegal = () => useSyncExternalStore(subscribeLegal, getLegalState);
