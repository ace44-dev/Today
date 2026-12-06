import type { StudentTestResult } from '../students/entities/student-intake.entity.js';

export interface TeacherNoticeInput {
  groupName: string;
  subject: string;
  level: number;
  studentName: string;
  grade: string;
  results: StudentTestResult[];
}

const pct = (correct: number, total: number) => (total ? Math.round((correct / total) * 100) : 0);

/**
 * O'quvchi guruhga qo'shilganda o'qituvchiga boradigan bildirishnoma: kim, test natijasi
 * va qaysi mavzu/darajalarda bilimi kam. Guruh fani bo'yicha natija bo'lsa faqat shu ko'rsatiladi.
 */
export function buildTeacherNotice(input: TeacherNoticeInput): { title: string; body: string } {
  const relevant = input.results.filter((result) => result.subject === input.subject);
  const results = relevant.length ? relevant : input.results;
  const lines = [`Guruh: ${input.groupName} (${input.subject}, ${input.level}-daraja)`, `O‘quvchi: ${input.studentName}${input.grade ? `, ${input.grade}` : ''}`];

  if (!results.length) {
    lines.push('Test natijasi yo‘q.');
  }
  for (const result of results) {
    lines.push(
      '',
      `${result.subject}: ${result.score}/${result.total} (${pct(result.score, result.total)}%), ${result.reached_level}-darajagacha yetdi.`,
    );
    const analysis = result.analysis;
    if (!analysis) {
      lines.push('Mavzu bo‘yicha tafsilot yo‘q (test eski tizimda topshirilgan).');
      continue;
    }
    lines.push(`Darajalar: ${analysis.levels.map((l) => `${l.level}-daraja ${l.correct}/${l.total}`).join(', ')}`);
    const weak = analysis.topics.filter((topic) => topic.correct < topic.total);
    if (weak.length) {
      lines.push(`Zaif mavzular: ${weak.map((t) => `${t.topic} (${t.correct}/${t.total})`).join(', ')}`);
    } else if (analysis.topics.length) {
      lines.push('Barcha mavzularda xatosiz.');
    }
    if (analysis.wrong.length) {
      lines.push(`Xato qilingan savollar: ${analysis.wrong.map((prompt) => `«${prompt}»`).join('; ')}`);
    }
  }
  return { title: `Guruhingizga yangi o‘quvchi: ${input.studentName}`, body: lines.join('\n') };
}
