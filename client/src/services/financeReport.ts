import { getAdminToken, logoutAdmin, redirectToLogin } from './auth';
import { getActiveFilial } from './filialStore';
import { ownerScopeHeader } from './ownerScopeStore';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

/** Davr bo'yicha moliyaviy hisobotni Excel (.xlsx) fayl sifatida yuklab oladi. */
export async function downloadFinanceReport(from: string, to: string): Promise<void> {
  const token = getAdminToken();
  if (!token) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Admin avtorizatsiyasi talab qilinadi.');
  }
  const response = await fetch(`${API_URL}/finance/report?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, {
    headers: { Authorization: `Bearer ${token}`, ...(getActiveFilial() ? { 'X-Filial': getActiveFilial() as string } : {}), ...ownerScopeHeader() },
  });
  if (response.status === 401) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Sessiya tugagan. Qayta tizimga kiring.');
  }
  if (response.status === 403) throw new Error('Bu amal uçun huquqingiz yetarli emas.');
  if (response.status === 429) throw new Error('Juda köp sörov. Bir daqiqadan keyin urinib köring.');
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error((Array.isArray(data.message) ? data.message.join(' ') : data.message) || 'Hisobotni tayyorlab bölmadi.');
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `moliya-hisobot-${from}_${to}.xlsx`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
