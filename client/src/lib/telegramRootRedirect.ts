const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

/**
 * Mini App saytning bosh sahifasida (`/`) ochilsa: BotFather'da manzil yo'lsiz yozilgan bo'lishi mumkin.
 * Telegram imzosi (tgWebAppData) qaysi botniki ekanini server tekshiradi: HR bot bo'lsa `/telegram/hr`,
 * aks holda o'qituvchi/o'quvchi kirish nuqtasi `/telegram` ochiladi. Qaytaradi: yo'naltirildimi.
 */
export async function redirectTelegramRoot(): Promise<boolean> {
  const { pathname, search, hash } = window.location;
  if (pathname !== '/' || !hash.includes('tgWebAppData=')) return false;
  const initData = new URLSearchParams(hash.slice(1)).get('tgWebAppData') ?? '';
  let target = '/telegram';
  try {
    const response = await fetch(`${API_URL}/telegram/hr/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData }),
    });
    if (response.ok) target = '/telegram/hr';
  } catch {
    // tarmoq xatosi: umumiy kirish nuqtasi
  }
  window.location.replace(`${target}${search}${hash}`);
  return true;
}
