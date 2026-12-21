import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { acceptedAnswers, buildItems, isAutoCorrect, type BankQuestion, type TestItem } from './hr-test-logic.js';

const MAX_QUESTIONS = 30;
const norm = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * Mashq rejimi: xodim o'z bölimi (va lavozimi) uchun nashr qilingan hamma testlarni istalgan vaqt ishlaydi.
 * Natija saqlanmaydi va hisobga kirmaydi; har savoldan keyin darhol to'g'ri javob va izoh ko'rsatiladi.
 */
@Injectable()
export class HrPracticeService {
  constructor(private readonly dataSource: DataSource) {}

  private async employee(employeeId: number) {
    const [row] = await this.dataSource.query(
      `SELECT department_id AS "departmentId", position_id AS "positionId", status FROM employees WHERE id = $1`, [employeeId]);
    if (!row || row.status === 'dismissed') throw new NotFoundException('Xodim topilmadi');
    return row as { departmentId: number | null; positionId: number | null };
  }

  /** Xodim mashq qila oladigan varaqlar. */
  async papers(employeeId: number) {
    const emp = await this.employee(employeeId);
    if (!emp.departmentId) return [];
    return this.dataSource.query(
      `SELECT p.id, p.title, p.description, p.purpose, p.duration_min AS "durationMin",
              (SELECT count(*)::int FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active) AS "questions"
         FROM hr_test_papers p
        WHERE p.department_id = $1 AND p.status = 'published' AND (p.position_id IS NULL OR p.position_id = $2)
          AND EXISTS (SELECT 1 FROM hr_test_questions q WHERE q.paper_id = p.id AND q.is_active)
        ORDER BY p.title`, [emp.departmentId, emp.positionId]);
  }

  private async accessiblePaper(employeeId: number, paperId: number) {
    const found = (await this.papers(employeeId) as { id: number; title: string }[]).find((p) => p.id === paperId);
    if (!found) throw new NotFoundException('Test topilmadi');
    return found;
  }

  /** Savollar aralashgan holda (30 tagacha), to'g'ri javobsiz. Javob `check` bilan tekshiriladi. */
  async start(employeeId: number, paperId: number) {
    const paper = await this.accessiblePaper(employeeId, paperId);
    const bank = (await this.dataSource.query(
      `SELECT id, level, text, options, correct, image_url AS "imageUrl", explanation, kind, answer FROM hr_test_questions WHERE paper_id = $1 AND is_active`, [paperId],
    )) as BankQuestion[];
    const shuffled = [...bank].sort(() => Math.random() - 0.5).slice(0, MAX_QUESTIONS);
    const items = buildItems(shuffled);
    return {
      paperId, title: paper.title,
      items: items.map((i) => ({ qid: i.qid, text: i.text, options: i.options, level: i.level, imageUrl: i.imageUrl ?? null, kind: i.kind ?? 'mcq' })),
    };
  }

  /** Bitta savolga javobni tekshiradi. Variantli savolda `answer` variant matni. Yozma savolda to'g'rilik `null`, namuna ko'rsatiladi. */
  async check(employeeId: number, paperId: number, qid: number, answer: string) {
    await this.accessiblePaper(employeeId, paperId);
    const [q] = (await this.dataSource.query(
      `SELECT id, level, text, options, correct, explanation, kind, answer FROM hr_test_questions WHERE id = $1 AND paper_id = $2 AND is_active`, [qid, paperId],
    )) as (BankQuestion & { kind: string })[];
    if (!q) throw new NotFoundException('Savol topilmadi');
    const kind = (q.kind ?? 'mcq') as 'mcq' | 'short' | 'open';
    const explanation = q.explanation ?? null;
    if (kind === 'open') return { correct: null as boolean | null, correctAnswer: null as string | null, sample: q.answer ?? null, explanation };
    if (kind === 'short') {
      const item: TestItem = { qid: q.id, level: q.level, text: q.text, options: [], correct: 0, kind: 'short', answer: q.answer };
      return { correct: isAutoCorrect(item, answer) as boolean | null, correctAnswer: acceptedAnswers(q.answer)[0] ?? null, sample: null, explanation };
    }
    const right = q.options[q.correct];
    return { correct: (norm(answer) === norm(right)) as boolean | null, correctAnswer: right, sample: null, explanation };
  }
}
