import { getAdminToken, logoutAdmin, redirectToLogin } from './auth';
import { getActiveFilial } from './filialStore';
import { ownerScopeHeader } from './ownerScopeStore';

const API_URL = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

async function authedFetch(path: string, fallbackError: string): Promise<Response> {
  const token = getAdminToken();
  if (!token) {
    logoutAdmin();
    redirectToLogin();
    throw new Error('Admin avtorizatsiyasi talab qilinadi.');
  }
  const response = await fetch(`${API_URL}${path}`, {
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
    throw new Error((Array.isArray(data.message) ? data.message.join(' ') : data.message) || fallbackError);
  }
  return response;
}

async function saveBlob(response: Response, filename: string) {
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const range = (from: string, to: string) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

/** Davr bo'yicha moliyaviy hisobotni Excel (.xlsx) fayl sifatida yuklab oladi. */
export async function downloadFinanceReport(from: string, to: string): Promise<void> {
  const response = await authedFetch(`/finance/report?${range(from, to)}`, 'Hisobotni tayyorlab bölmadi.');
  await saveBlob(response, `moliya-hisobot-${from}_${to}.xlsx`);
}

/** Xarajatlarni Excel (.xlsx) qilib yuklab oladi: ro'yxat va turlar bo'yicha xulosa. */
export async function downloadExpensesXlsx(from: string, to: string): Promise<void> {
  const response = await authedFetch(`/finance/expenses/export.xlsx?${range(from, to)}`, 'Xarajatlarni tayyorlab bölmadi.');
  await saveBlob(response, `xarajatlar-${from}_${to}.xlsx`);
}

interface ExpenseExport {
  from: string; to: string; total: number; filialCount: number;
  rows: { spentAt: string; filialName: string | null; category: string; note: string | null; method: string | null; amount: number; createdByName: string | null }[];
  groups: { category: string; count: number; amount: number; percent: number }[];
}

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);
const dmy = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}.${m}.${y}`; };
const sum = (n: number) => `${Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')} söm`;
const pct = (n: number) => `${String(n).replace('.', ',')}%`;

/**
 * Xarajatlarni PDF qilish: chop etish sahifasi ochiladi, brauzer oynasida "PDF sifatida saqlash" tanlanadi.
 * Oyna bosilgan zahoti ochiladi (aks holda brauzer bloklaydi), ma'lumot keyin yoziladi.
 */
export async function printExpenses(from: string, to: string): Promise<void> {
  const win = window.open('', '_blank');
  if (!win) throw new Error('Brauzer yangi oynani tösib qöydi. Qalqib çiquvçi oynalarga ruxsat bering.');
  win.document.write('<p style="font-family:sans-serif;padding:24px">Tayyorlanmoqda…</p>');
  let data: ExpenseExport;
  try {
    data = await (await authedFetch(`/finance/expenses/export?${range(from, to)}`, 'Xarajatlarni tayyorlab bölmadi.')).json() as ExpenseExport;
  } catch (cause) {
    win.close();
    throw cause;
  }
  const many = data.filialCount > 1;
  const filial = many ? 'Barça filiallar' : (data.rows[0]?.filialName ?? '');
  const method = (m: string | null) => (m === 'cash' ? 'Naqd' : m === 'card' ? 'Karta' : '—');
  const groups = data.groups.map((g) => `<tr><td>${esc(g.category)}</td><td class="n">${g.count}</td><td class="n">${sum(g.amount)}</td><td class="n">${pct(g.percent)}</td></tr>`).join('');
  const rows = data.rows.map((r) => `<tr><td>${dmy(r.spentAt)}</td>${many ? `<td>${esc(r.filialName)}</td>` : ''}<td>${esc(r.category)}</td><td>${esc(r.note || '—')}</td><td>${method(r.method)}</td><td class="n">${sum(r.amount)}</td><td>${esc(r.createdByName || '')}</td></tr>`).join('');
  const html = `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Xarajatlar ${dmy(data.from)}–${dmy(data.to)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #0f172a; font-size: 11.5px; }
  h1 { margin: 0 0 2px; font-size: 20px; }
  .meta { margin: 0 0 14px; color: #475569; font-size: 12px; }
  .total { display: inline-block; margin: 0 0 16px; padding: 8px 12px; border-radius: 8px; background: #0f1b33; color: #fff; font-size: 14px; font-weight: 700; }
  h2 { margin: 16px 0 6px; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; }
  th { padding: 6px 6px; background: #1e293b; color: #fff; text-align: left; font-size: 10.5px; font-weight: 600; }
  td { padding: 5px 6px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  td.n, th.n { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tfoot td { font-weight: 700; background: #f1f5f9; }
  tr { break-inside: avoid; }
  .foot { margin-top: 14px; color: #64748b; font-size: 10px; }
  .empty { padding: 20px 0; color: #64748b; }
</style></head><body>
<h1>Xarajatlar</h1>
<p class="meta">${dmy(data.from)} — ${dmy(data.to)}${filial ? ` · ${esc(filial)}` : ''} · ${data.rows.length} ta yozuv</p>
<div class="total">Jami: ${sum(data.total)}</div>
${data.rows.length === 0 ? '<p class="empty">Bu davrda xarajat yozilmagan.</p>' : `
<h2>Turlar böyiça</h2>
<table><thead><tr><th>Turi</th><th class="n">Neçta</th><th class="n">Summa</th><th class="n">Ulushi</th></tr></thead><tbody>${groups}</tbody>
<tfoot><tr><td>Jami</td><td class="n">${data.rows.length}</td><td class="n">${sum(data.total)}</td><td class="n">100%</td></tr></tfoot></table>
<h2>Barça xarajatlar</h2>
<table><thead><tr><th>Sana</th>${many ? '<th>Filial</th>' : ''}<th>Turi</th><th>Nimaga</th><th>Qaysi puldan</th><th class="n">Summa</th><th>Kiritdi</th></tr></thead><tbody>${rows}</tbody>
<tfoot><tr><td colspan="${many ? 5 : 4}">Jami</td><td class="n">${sum(data.total)}</td><td></td></tr></tfoot></table>`}
<p class="foot">Today Ta’lim · tayyorlandi: ${new Date().toLocaleDateString('ru-RU')} ${new Date().toTimeString().slice(0, 5)}</p>
<script>window.onload = function () { setTimeout(function () { window.print(); }, 150); };</script>
</body></html>`;
  win.document.open();
  win.document.write(html);
  win.document.close();
}
