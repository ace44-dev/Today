import type { DataSource } from 'typeorm';
import { foldAlphabet } from './alphabet-fold.js';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export type PageParams = { page: number; pageSize: number; offset: number };

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

/**
 * `?page=` berilsa — sahifalash yoqiladi, aks holda `null` (eski xulq-atvor:
 * massiv qaytadi, shuning uchun mavjud iste'molchilar buzilmaydi).
 */
export function parsePage(page?: string, pageSize?: string): PageParams | null {
  if (page === undefined || page === '') return null;
  const safePage = Math.max(1, Math.floor(Number(page)) || 1);
  const requested = Math.floor(Number(pageSize));
  const safeSize = requested >= 1 ? Math.min(MAX_PAGE_SIZE, requested) : DEFAULT_PAGE_SIZE;
  return { page: safePage, pageSize: safeSize, offset: (safePage - 1) * safeSize };
}

export function toPaged<T>(items: T[], total: number, params: PageParams): Paged<T> {
  return { items, total, page: params.page, pageSize: params.pageSize };
}

/** Qidiruv matni -> `%matn%` (alifbo kaliti: sh=ş, o'=ö...; LIKE belgilari qochirilgan); bo'sh bo'lsa `null`. Ustun tomonida `tt_fold(ustun) LIKE` ishlating. */
export function likeTerm(q?: string): string | null {
  const text = q ? foldAlphabet(q.trim()).slice(0, 100) : '';
  if (!text) return null;
  return `%${text.replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/** Parametrlangan WHERE qismini yig'adi: `$1, $2…` raqamlarini o'zi beradi. */
export class WhereBuilder {
  readonly params: unknown[] = [];
  private readonly clauses: string[] = [];

  /** `build` qo'shilgan qiymatning `$n` belgisini oladi (bir necha marta ishlatish mumkin). */
  add(build: (placeholder: string) => string, value: unknown): this {
    if (value === undefined || value === null || value === '') return this;
    this.params.push(value);
    this.clauses.push(build(`$${this.params.length}`));
    return this;
  }

  /** Qiymatsiz shart. */
  raw(clause: string): this {
    if (clause.trim()) this.clauses.push(clause);
    return this;
  }

  get sql(): string {
    return this.clauses.length ? `WHERE ${this.clauses.join(' AND ')}` : '';
  }
}

export type QueryPagedOptions = {
  /** `SELECT … FROM …` (WHERE va ORDER BY siz). */
  select: string;
  /** Jami sonni hisoblash uchun `SELECT COUNT(*)::int AS n FROM …` (select bilan bir xil JOIN lar, WHERE siz). */
  countFrom: string;
  where: WhereBuilder;
  orderBy: string;
  paging: PageParams | null;
  /** Sahifalash o'chiq bo'lganda eski cheklov. */
  legacyLimit?: number;
};

/** Sahifalash yoqilgan bo'lsa `{items,total,page,pageSize}`, aks holda massiv qaytaradi. */
export async function queryPaged<T = unknown>(
  dataSource: DataSource,
  options: QueryPagedOptions,
): Promise<T[] | Paged<T>> {
  const { select, countFrom, where, orderBy, paging, legacyLimit } = options;
  if (!paging) {
    return dataSource.query(
      `${select} ${where.sql} ORDER BY ${orderBy}${legacyLimit ? ` LIMIT ${legacyLimit}` : ''}`,
      where.params,
    );
  }
  const [count] = await dataSource.query(`${countFrom} ${where.sql}`, where.params);
  const items: T[] = await dataSource.query(
    `${select} ${where.sql} ORDER BY ${orderBy}
     LIMIT $${where.params.length + 1} OFFSET $${where.params.length + 2}`,
    [...where.params, paging.pageSize, paging.offset],
  );
  return toPaged(items, count?.n ?? 0, paging);
}

/** Xotiradagi massivni filtrlangandan keyin sahifalaydi. */
export function paginateArray<T>(items: T[], paging: PageParams): Paged<T> {
  return toPaged(items.slice(paging.offset, paging.offset + paging.pageSize), items.length, paging);
}
