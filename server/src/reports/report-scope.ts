import { DataSource } from 'typeorm';
import type { FilialScope } from '../filials/filial-scope.js';

export type QueryFn = <T = Record<string, unknown>[]>(sql: string, params?: unknown[]) => Promise<T>;

/** Butun son ro'yxatini SQL ga xavfsiz qo'yish uchun (raqam bo'lmagan qiymat tashlab yuboriladi). */
const idList = (ids: number[]) => ids.filter((id) => Number.isInteger(id)).join(',') || '0';

/**
 * Hisobot so'rovlari o'zgarmasdan ishlashi uchun: tanlangan filiallar hamma faol filialni qoplamasa,
 * so'rov davomida jadvallar shu filiallarga cheklangan vaqtincha ko'rinishlar (TEMP VIEW) bilan almashtiriladi
 * (vaqtincha sxema qidiruvda birinchi turadi). Tranzaksiya oxirida ROLLBACK qilinadi, ko'rinishlar yo'qoladi.
 * Hamma filial tanlangan bo'lsa ko'rinishlar yaratilmaydi, so'rovlar oldingidek ishlaydi.
 * Kitob tushumi (`book_income`: o'quvchilar kitob uchun to'lagan pul) filialga bog'langan. Nashriyotga to'lov markaziy,
 * shuning uchun filial kesimida nolga teng.
 */
export async function runScoped<T>(dataSource: DataSource, scope: FilialScope, work: (query: QueryFn) => Promise<T>): Promise<T> {
  const active: { id: number }[] = await dataSource.query(`SELECT id FROM filials WHERE is_active = true`);
  const covered = active.every((filial) => scope.ids.includes(filial.id));
  if (covered) return work((sql, params) => dataSource.query(sql, params));

  const ids = idList(scope.ids);
  const inGroups = `SELECT id FROM public.groups WHERE filial_id IN (${ids})`;
  const inSchoolGroups = `SELECT id FROM public.school_groups WHERE filial_id IN (${ids})`;
  const inLessons = `SELECT id FROM public.lesson_plans WHERE group_id IN (${inSchoolGroups})`;
  const users = `SELECT * FROM public.users u WHERE u.filial_id IN (${ids})
                 OR EXISTS (SELECT 1 FROM public.user_filials uf WHERE uf.user_id = u.id AND uf.filial_id IN (${ids}))`;
  const views: Record<string, string> = {
    payments: `SELECT * FROM public.payments WHERE filial_id IN (${ids})`,
    expenses: `SELECT * FROM public.expenses WHERE filial_id IN (${ids})`,
    student_intakes: `SELECT * FROM public.student_intakes WHERE filial_id IN (${ids})`,
    school_students: `SELECT * FROM public.school_students WHERE filial_id IN (${ids})`,
    groups: `SELECT * FROM public.groups WHERE filial_id IN (${ids})`,
    group_members: `SELECT * FROM public.group_members WHERE group_id IN (${inGroups})`,
    school_groups: `SELECT * FROM public.school_groups WHERE filial_id IN (${ids})`,
    lesson_plans: `SELECT * FROM public.lesson_plans WHERE group_id IN (${inSchoolGroups})`,
    lesson_journal_entries: `SELECT * FROM public.lesson_journal_entries WHERE lesson_id IN (${inLessons})`,
    applications: `SELECT * FROM public.applications WHERE filial_id IN (${ids})`,
    users,
    kpi_entries: `SELECT * FROM public.kpi_entries WHERE user_id IN (SELECT id FROM (${users}) s)`,
    employees: `SELECT * FROM public.employees WHERE filial_id IN (${ids})`,
    hr_payroll: `SELECT * FROM public.hr_payroll WHERE employee_id IN (SELECT id FROM public.employees WHERE filial_id IN (${ids}))`,
    book_income: `SELECT * FROM public.book_income WHERE branch IN (SELECT book_key FROM public.filials WHERE id IN (${ids}))`,
    bf_supplier_payments: `SELECT * FROM public.bf_supplier_payments WHERE false`,
  };

  const runner = dataSource.createQueryRunner();
  await runner.connect();
  try {
    await runner.startTransaction();
    for (const [name, select] of Object.entries(views)) await runner.query(`CREATE TEMP VIEW ${name} AS ${select}`);
    // Bitta ulanishda so'rovlar ketma-ket yuborilishi kerak (Promise.all bir vaqtda yuboradi).
    let chain: Promise<unknown> = Promise.resolve();
    const serial: QueryFn = (sql, params) => {
      const next = chain.then(() => runner.query(sql, params));
      chain = next.catch(() => undefined);
      return next as Promise<never>;
    };
    return await work(serial);
  } finally {
    // Ko'rinishlar tranzaksiya bilan birga yo'qoladi.
    try { await runner.rollbackTransaction(); } catch { /* ulanish uzilgan bo'lsa ham bo'shatamiz */ }
    await runner.release();
  }
}
