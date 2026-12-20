import { escapeHtml, formatDay, printReportHtml, REPORT_STYLE } from "./psychPdf";

/** Ota-onaga beriladigan bir betlik test natijasi. */
export type TestPdfSubject = {
  subject: string;
  levelLabel: string;
  score: number;
  total: number;
  completedAt?: string;
  levels: { level: number; correct: number; total: number }[];
  topics: { topic: string; correct: number; total: number }[];
};
export type TestPdfInput = {
  fullName: string;
  grade?: string | null;
  school?: string | null;
  results: TestPdfSubject[];
  /** CEFR skill testi (tinglab va o'qib tushunish), bo'lsa. */
  skills?: { rows: { label: string; correct: number; total: number }[]; confirmed: boolean; claimed: string };
};

const pct = (part: number, total: number) => (total ? Math.round((part / total) * 100) : 0);
const tone = (value: number) => (value >= 70 ? "#16a34a" : value >= 40 ? "#d97706" : "#dc2626");

const bar = (value: number) => `<span class="bar"><i style="width:${value}%;background:${tone(value)}"></i></span>`;

function rowsHtml(rows: { label: string; correct: number; total: number }[]): string {
  return rows
    .map((row) => {
      const value = pct(row.correct, row.total);
      return `<div class="r"><span class="l">${escapeHtml(row.label)}</span>${bar(value)}<span class="n">${row.correct}/${row.total}</span></div>`;
    })
    .join("");
}

export function buildTestReportHtml(input: TestPdfInput): string {
  const meta = [input.grade, input.school].filter(Boolean).map((part) => escapeHtml(String(part))).join(" · ");
  const cards = input.results
    .map((result) => {
      const value = pct(result.score, result.total);
      const levels = rowsHtml(result.levels.map((item) => ({ label: `${item.level}-daraja`, correct: item.correct, total: item.total })));
      const topics = rowsHtml(result.topics.map((item) => ({ label: item.topic, correct: item.correct, total: item.total })));
      return `<section class="card">
  <div class="top"><div><h3>${escapeHtml(result.subject)}</h3>${result.completedAt ? `<p>${formatDay(result.completedAt)}</p>` : ""}</div><div class="lvl">${escapeHtml(result.levelLabel)}</div></div>
  <div class="r big"><span class="l">Töğri javoblar</span>${bar(value)}<span class="n">${result.score}/${result.total} · ${value}%</span></div>
  ${levels ? `<h2>Daraja böyiça</h2>${levels}` : ""}
  ${topics ? `<h2>Mavzular böyiça</h2>${topics}` : ""}
</section>`;
    })
    .join("");
  const skills = input.skills
    ? `<section class="card"><div class="top"><div><h3>CEFR skill testi</h3><p>Aytilgan daraja: ${escapeHtml(input.skills.claimed)}</p></div><div class="lvl">${input.skills.confirmed ? "Tasdiqlandi" : "Tasdiqlanmadi"}</div></div>${rowsHtml(input.skills.rows)}</section>`
    : "";
  return `<!doctype html><html lang="uz"><head><meta charset="utf-8"><title>Test natijasi — ${escapeHtml(input.fullName)}</title>
<style>${REPORT_STYLE}
  .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 10px 12px; }
  .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 8px; }
  h3 { font-size: 15px; margin: 0; }
  .top p { margin: 0; color: #6b7280; font-size: 11px; }
  .lvl { font-weight: 700; font-size: 13px; border: 1.5px solid #111827; border-radius: 999px; padding: 2px 12px; white-space: nowrap; }
  .card h2 { margin: 10px 0 4px; }
  .r { display: grid; grid-template-columns: 38% 1fr 64px; align-items: center; gap: 8px; margin: 3px 0; }
  .r.big { grid-template-columns: 38% 1fr 96px; font-weight: 600; }
  .l { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .n { text-align: right; color: #374151; font-variant-numeric: tabular-nums; }
  .bar { display: block; height: 8px; background: #f3f4f6; border-radius: 99px; overflow: hidden; }
  .bar i { display: block; height: 100%; border-radius: 99px; }
</style></head><body>
<header>
  <div><h1>${escapeHtml(input.fullName)}</h1><p>${meta}</p></div>
  <div class="kind">Test natijasi</div>
</header>
${cards}${skills}
</body></html>`;
}

export function printTestReport(input: TestPdfInput): void {
  printReportHtml(buildTestReportHtml(input));
}
