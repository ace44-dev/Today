/**
 * Psixologik so'rovnoma xulosasini PDF qilish: chop etish oynasi ochiladi, "PDF sifatida saqlash" tanlanadi.
 * Alohida kutubxona kerak emas; sahifa yashirin iframe'da tayyorlanadi.
 */
export type PsychPdfAnswer = { key: string; category: "family" | "study" | "character"; prompt: string; answer: string; flag?: boolean };
export type PsychPdfInput = {
  fullName: string;
  phone?: string | null;
  grade?: string | null;
  school?: string | null;
  finishedAt: string;
  answers: PsychPdfAnswer[];
};

const TITLES: Record<PsychPdfAnswer["category"], string> = {
  family: "Oila va uy sharoiti",
  study: "O‘qish odatlari",
  character: "Xarakter va muloqot",
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const formatDay = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" });
};

export function buildPsychReportHtml(input: PsychPdfInput): string {
  const flagged = input.answers.filter((item) => item.flag);
  const meta = [input.grade, input.school, input.phone].filter(Boolean).map((part) => escapeHtml(String(part))).join(" · ");
  const sections = (Object.keys(TITLES) as PsychPdfAnswer["category"][])
    .map((category) => {
      const rows = input.answers.filter((item) => item.category === category);
      if (rows.length === 0) return "";
      const items = rows
        .map(
          (item) => `<li class="${item.flag ? "flag" : ""}"><p class="q">${escapeHtml(item.prompt)}</p><p class="a">${item.flag ? "⚑ " : ""}${escapeHtml(item.answer)}</p></li>`,
        )
        .join("");
      return `<section><h2>${TITLES[category]}</h2><ul>${items}</ul></section>`;
    })
    .join("");
  const flaggedBlock = flagged.length
    ? `<section class="summary"><h2>E’tibor talab qiladigan javoblar (${flagged.length})</h2><ul>${flagged
        .map((item) => `<li><p class="q">${escapeHtml(item.prompt)}</p><p class="a">${escapeHtml(item.answer)}</p></li>`)
        .join("")}</ul></section>`
    : `<section class="summary"><h2>Umumiy xulosa</h2><p>E’tibor talab qiladigan javob yo‘q.</p></section>`;

  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Psixologik so‘rovnoma — ${escapeHtml(input.fullName)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  * { box-sizing: border-box; }
  body { font: 13px/1.5 system-ui, "Segoe UI", Arial, sans-serif; color: #111827; margin: 0; }
  header { border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 14px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  header p { margin: 0; color: #4b5563; }
  h2 { font-size: 13px; text-transform: uppercase; letter-spacing: .04em; color: #4b5563; margin: 16px 0 6px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { border: 1px solid #e5e7eb; border-radius: 6px; padding: 6px 10px; margin-bottom: 6px; break-inside: avoid; }
  li.flag, .summary li { border-color: #f59e0b; background: #fffbeb; }
  .q { margin: 0; color: #4b5563; }
  .a { margin: 2px 0 0; font-weight: 600; }
  .summary { margin-top: 12px; }
  footer { margin-top: 16px; color: #6b7280; font-size: 11px; }
</style></head><body>
<header><h1>${escapeHtml(input.fullName)}</h1><p>${meta ? `${meta} · ` : ""}So‘rovnoma sanasi: ${formatDay(input.finishedAt)} · ${input.answers.length} ta javob</p></header>
${flaggedBlock}${sections}
<footer>Bu tashxis emas: suhbat uchun ishora. Today Ta’lim Markazi.</footer>
</body></html>`;
}

/** Yashirin iframe'da chop etish oynasini ochadi; "PDF sifatida saqlash" bilan fayl bo'ladi. */
export function printPsychReport(input: PsychPdfInput): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  doc.open();
  doc.write(buildPsychReportHtml(input));
  doc.close();
  const cleanup = () => window.setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup);
  window.setTimeout(() => {
    win.focus();
    win.print();
  }, 150);
}
