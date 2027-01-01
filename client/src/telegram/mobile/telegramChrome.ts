import { useEffect } from 'react';

type Impact = 'light' | 'medium' | 'heavy' | 'rigid' | 'soft';
type Notification = 'error' | 'success' | 'warning';

export type TelegramWebApp = {
  initData?: string;
  initDataUnsafe?: { user?: { first_name?: string } };
  ready?: () => void;
  expand?: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openLink?: (url: string) => void;
  /** QR skaner (Bot API 6.4+): callback true qaytarsa oyna yopiladi. */
  showScanQrPopup?: (params: { text?: string }, callback: (text: string) => boolean | void) => void;
  closeScanQrPopup?: () => void;
  isVersionAtLeast?: (version: string) => boolean;
  BackButton?: { show: () => void; hide: () => void; onClick: (callback: () => void) => void; offClick: (callback: () => void) => void };
  HapticFeedback?: { impactOccurred?: (style: Impact) => void; selectionChanged?: () => void; notificationOccurred?: (type: Notification) => void };
};
export const telegram = () => (window as unknown as { Telegram?: { WebApp?: TelegramWebApp } }).Telegram?.WebApp;
/** Telegram'ning o'z "Orqaga" tugmasi bor-yo'qligi (yo'q bo'lsa ilova ichidagi tugma ko'rsatiladi). */
export const hasNativeBack = () => Boolean(telegram()?.BackButton);

export const haptic = {
  tap: () => telegram()?.HapticFeedback?.selectionChanged?.(),
  light: () => telegram()?.HapticFeedback?.impactOccurred?.('light'),
  success: () => telegram()?.HapticFeedback?.notificationOccurred?.('success'),
  error: () => telegram()?.HapticFeedback?.notificationOccurred?.('error'),
};

/** Ilova ochilganda: to'liq ekran, vertikal swipe bilan yopilib ketmasin, rang tizim bilan mos. */
export function useTelegramChrome(background = '#f4f5f8') {
  useEffect(() => {
    const app = telegram();
    app?.ready?.();
    app?.expand?.();
    app?.disableVerticalSwipes?.();
    try { app?.setHeaderColor?.(background); app?.setBackgroundColor?.(background); } catch { /* eski versiya */ }
  }, [background]);
}

/** Telegram'ning native "Orqaga" tugmasini bog'laydi. */
export function useNativeBack(active: boolean, onBack: () => void) {
  useEffect(() => {
    const button = telegram()?.BackButton;
    if (!button || !active) return undefined;
    button.show();
    button.onClick(onBack);
    return () => { button.offClick(onBack); button.hide(); };
  }, [active, onBack]);
}
