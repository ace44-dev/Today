import { useSyncExternalStore } from 'react';
import { getMessagesState, subscribeMessages } from './messagesStore';

export const useMessages = () => useSyncExternalStore(subscribeMessages, getMessagesState);
