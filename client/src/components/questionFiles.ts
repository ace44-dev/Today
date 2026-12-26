import { adminBlob } from '../services/adminApi';

export type ToolQuestion = { text: string; options: string[]; correct: number; needsReview?: boolean };

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** To'g'ri javobni A ga qo'yadi, qolganlarini tartibi bilan B, C, D ga. Bo'sh variantlar tashlanadi. */
export function correctFirst(q: ToolQuestion): string[] {
  const filled = q.options.map((text, index) => ({ text: text.trim(), index })).filter((o) => o.text);
  const right = filled.find((o) => o.index === q.correct);
  const rest = filled.filter((o) => o.index !== q.correct).map((o) => o.text);
  return right ? [right.text, ...rest] : rest;
}

/** "Tekshirish" sahifasi: savollar, to'g'ri javob A da. Matn HTML sifatida emas, oddiy matn bo'lib chiqadi. */
export function checkSheetHtml(title: string, questions: ToolQuestion[]): string {
  const items = questions.filter((q) => q.text.trim()).map((q, i) => {
    // To'g'ri javob bo'sh variantga ko'rsatsa, hech biri belgilanmaydi va ogohlantirish chiqadi.
    const marked = Boolean(q.options[q.correct]?.trim());
    const list = marked ? correctFirst(q) : q.options.map((o) => o.trim()).filter(Boolean);
    const opts = list.map((o, j) => `<li${marked && j === 0 ? ' class="ok"' : ''}><b>${LETTERS[j]})</b> ${escapeHtml(o)}</li>`).join('');
    const warn = marked ? '' : '<p class="warn">Tögri javob belgilanmagan.</p>';
    return `<section><p><b>${i + 1}.</b> ${escapeHtml(q.text)}</p><ul>${opts}</ul>${warn}</section>`;
  }).join('');
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
body{font:15px/1.5 system-ui,sans-serif;color:#111;max-width:760px;margin:24px auto;padding:0 16px}
h1{font-size:20px;margin:0 0 4px}.note{color:#555;margin:0 0 18px}section{break-inside:avoid;margin:0 0 14px}
section p{margin:0 0 4px}ul{list-style:none;margin:0;padding-left:18px}li.ok{color:#047857;font-weight:600}.warn{color:#b91c1c;font-weight:600;margin:4px 0 0 18px}
@media print{.note{display:none}}</style></head><body><h1>${escapeHtml(title)}</h1>
<p class="note">Hamma savolda tögri javob A da. Çop etiş yoki PDF saqlaş: Ctrl+P.</p>${items || '<p>Savol yöq.</p>'}</body></html>`;
}

/** Fanga mos Excel namunasini yuklab beradi. */
export async function downloadQuestionTemplate(subject?: string): Promise<void> {
  const blob = await adminBlob(`/tests/files/template${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `savollar-namuna${subject ? `-${subject}` : ''}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "Tekshirish" oynasini ochadi. Oyna ochilmasa xato matnini qaytaradi. */
export function openCheckSheet(title: string, questions: ToolQuestion[]): string | null {
  const w = window.open('', '_blank');
  if (!w) return "Brauzer yangi oynani oçişga ruxsat bermadi.";
  w.document.open(); w.document.write(checkSheetHtml(title, questions)); w.document.close();
  return null;
}
