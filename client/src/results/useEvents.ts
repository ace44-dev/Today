import { useSyncExternalStore } from 'react';
import { getEventsState, subscribeEvents } from './eventsStore';

export const useEvents = () => useSyncExternalStore(subscribeEvents, getEventsState);
