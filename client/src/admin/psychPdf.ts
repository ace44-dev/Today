/**
 * Ota-onaga beriladigan bir betlik hisobotlar (psixologik sörovnoma va test natijasi).
 * Chop etish oynasi ochiladi, "PDF sifatida saqlash" tanlanadi. Alohida kutubxona kerak emas.
 * Mazmun A4 ning bir betiga sig'maganda, sahifa avtomatik kichraytiriladi.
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
  family: "Oila va uy şaroiti",
  study: "Öqiş odatlari",
  character: "Xarakter va muloqot",
};

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const formatDay = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Ikkala hisobot uchun umumiy uslub: ixcham, oq-qora, bir bet. */
export const REPORT_STYLE = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font: 12px/1.4 system-ui, "Segoe UI", Arial, sans-serif; color: #111827; margin: 0; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; border-bottom: 2px solid #111827; padding-bottom: 8px; margin-bottom: 12px; }
  h1 { font-size: 20px; margin: 0; line-height: 1.2; }
  header p { margin: 2px 0 0; color: #4b5563; }
  .kind { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: #6b7280; text-align: right; white-space: nowrap; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #6b7280; margin: 0 0 5px; }
  section { break-inside: avoid; margin-bottom: 12px; }
`;

/** Yashirin iframe'da chop etish oynasini ochadi; "PDF sifatida saqlash" bilan fayl bo'ladi. */
export function printReportHtml(html: string): void {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:186mm;height:10px;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();
  const cleanup = () => window.setTimeout(() => frame.remove(), 1000);
  win.addEventListener("afterprint", cleanup);
  window.setTimeout(() => {
    // A4 (297mm) dan chekka 24mm; sig'masa, bir betga kichraytiriladi.
    const limit = ((297 - 24) * 96) / 25.4;
    const height = doc.body.scrollHeight;
    if (height > limit) (doc.body.style as CSSStyleDeclaration & { zoom: string }).zoom = String(limit / height);
    win.focus();
    win.print();
  }, 150);
}

export function buildPsychReportHtml(input: PsychPdfInput): string {
  const flagged = input.answers.filter((item) => item.flag).length;
  const meta = [input.grade, input.school, input.phone].filter(Boolean).map((part) => escapeHtml(String(part))).join(" · ");
  const sections = (Object.keys(TITLES) as PsychPdfAnswer["category"][])
    .map((category) => {
      const rows = input.answers.filter((item) => item.category === category);
      if (rows.length === 0) return "";
      const items = rows
        .map((item) => `<li class="${item.flag ? "flag" : ""}"><span class="q">${escapeHtml(item.prompt)}</span><b class="a">${escapeHtml(item.answer)}</b></li>`)
        .join("");
      return `<section><h2>${TITLES[category]}</h2><ul>${items}</ul></section>`;
    })
    .join("");
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Psixologik sörovnoma — ${escapeHtml(input.fullName)}</title>
<style>${REPORT_STYLE}
  .cols { column-count: 2; column-gap: 8mm; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { padding: 4px 0 4px 8px; margin-bottom: 4px; border-left: 3px solid #e5e7eb; break-inside: avoid; }
  li.flag { border-left-color: #d97706; background: #fffbeb; }
  .q { display: block; color: #6b7280; font-size: 11px; }
  .a { display: block; font-weight: 600; }
  .legend { margin-top: 2px; font-size: 11px; color: #92400e; }
</style></head><body>
<header>
  <div><h1>${escapeHtml(input.fullName)}</h1><p>${meta}${meta ? " · " : ""}${formatDay(input.finishedAt)}</p>${flagged ? `<p class="legend">Sariq çiziq: ${flagged} ta javob e’tibor talab qiladi</p>` : ""}</div>
  <div class="kind">Psixologik sörovnoma</div>
</header>
<div class="cols">${sections}</div>
</body></html>`;
}

export function printPsychReport(input: PsychPdfInput): void {
  printReportHtml(buildPsychReportHtml(input));
}
