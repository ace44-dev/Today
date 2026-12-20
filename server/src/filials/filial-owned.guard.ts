import { CanActivate, ExecutionContext, Injectable, NotFoundException, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard.js';

/** Filial ustuni bor jadvallar (SQL ga qo'yiladigani shu ro'yxatdan, foydalanuvchi kiritmaydi). */
export type FilialTable =
  | 'student_intakes'
  | 'groups'
  | 'school_groups'
  | 'rooms'
  | 'payments'
  | 'expenses'
  | 'exam_events'
  | 'exam_sittings'
  | 'event_appeals'
  | 'tasks'
  | 'makeup_lessons'
  | 'teacher_results'
  | 'exam_tablets'
  | 'events'
  | 'applications'
  | 'legal_cases'
  | 'purchases';

export interface FilialOwnedMeta {
  table: FilialTable;
  /** Marshrut parametri nomi (odatda `id`). */
  param: string;
  /** `uuid` — id matn ko'rinishida (o'quvchi anketasi), `int` — butun son. */
  type: 'int' | 'uuid';
}

export const FILIAL_OWNED_KEY = 'filialOwned';

/**
 * Marshrut `:id` bo'yicha yozuvga murojaat qilsa, yozuv foydalanuvchi ko'radigan filialda ekanini tekshiradi:
 * boshqa filialniki bo'lsa `404` (mavjudligi ham bildirilmaydi). `filial_id` bo'sh yozuv (umumiy) hammaga ochiq.
 */
export const FilialOwned = (table: FilialTable, options: Partial<Pick<FilialOwnedMeta, 'param' | 'type'>> = {}) =>
  SetMetadata(FILIAL_OWNED_KEY, { table, param: options.param ?? 'id', type: options.type ?? 'int' } satisfies FilialOwnedMeta);

/** Jadval bevosita `filial_id` ga ega bo'lmasa, filial boshqa jadval orqali topiladi. */
const FILIAL_QUERY: Partial<Record<FilialTable, string>> = {
  teacher_results: 'SELECT u.filial_id FROM teacher_results r JOIN users u ON u.id = r.teacher_id WHERE r.id = $1',
  makeup_lessons: 'SELECT g.filial_id FROM makeup_lessons m JOIN lesson_plans l ON l.id = m.lesson_id JOIN school_groups g ON g.id = l.group_id WHERE m.id = $1',
  tasks: 'SELECT u.filial_id FROM tasks t JOIN users u ON u.id = t.assignee_id WHERE t.id = $1',
  event_appeals: 'SELECT e.filial_id FROM event_appeals a JOIN events e ON e.id = a.event_id WHERE a.id = $1',
  exam_sittings: 'SELECT e.filial_id FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class FilialOwnedGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<FilialOwnedMeta | undefined>(FILIAL_OWNED_KEY, [context.getHandler(), context.getClass()]);
    if (!meta) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest & { params?: Record<string, string> }>();
    const scope = request.filial;
    if (!scope) return true;
    const raw = request.params?.[meta.param];
    if (raw === undefined) return true;
    // Noto'g'ri formatdagi id ni oddiy tekshiruv (pipe) rad etadi; bu yerda so'rovni bazaga yubormaymiz.
    if (meta.type === 'int' ? !/^\d{1,9}$/.test(raw) : !UUID.test(raw)) return true;
    const [row] = (await this.dataSource.query(FILIAL_QUERY[meta.table] ?? `SELECT filial_id FROM ${meta.table} WHERE id = $1`, [raw])) as { filial_id: number | null }[];
    if (!row || row.filial_id === null) return true;
    if (!scope.ids.includes(Number(row.filial_id))) throw new NotFoundException('Topilmadi.');
    return true;
  }
}
