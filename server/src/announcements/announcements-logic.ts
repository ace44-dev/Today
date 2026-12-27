import { BadRequestException, ForbiddenException } from '@nestjs/common';

/** Kimga: xodimlar, o'quvchilar yoki hammaga. */
export const AUDIENCES = ['staff', 'students', 'all'] as const;
export type Audience = (typeof AUDIENCES)[number];

/** Rahbariyat: e'lon yubora oladiganlar. */
export const AUTHOR_ROLES = ['superadmin', 'head_manager', 'hr'] as const;

/** Xodim e'lonini cheklash mumkin bo'lgan rollar (planshet va o'quvchi emas). */
export const TARGET_ROLES = ['superadmin', 'manager', 'head_manager', 'accountant', 'chief_accountant', 'teacher', 'support_teacher',
  'head_teacher', 'examiner', 'author', 'hr', 'yurist', 'warehouse', 'branch', 'sales', 'project_manager', 'publisher'] as const;

export type AnnouncementTarget = { audience: Audience; filialId: number | null; roles: string[] | null };

/** Muallif roliga qarab e'lon kimga borishini aniqlaydi; ruxsat bo'lmasa xato beradi. */
export function resolveTarget(
  actor: { role: string; filialId: number | null },
  input: { audience: Audience; filialId?: number | null; roles?: string[] | null },
): AnnouncementTarget {
  if (!(AUTHOR_ROLES as readonly string[]).includes(actor.role)) throw new ForbiddenException('E’lonni faqat rahbariyat yuboradi.');
  if (!(AUDIENCES as readonly string[]).includes(input.audience)) throw new BadRequestException('Kimga yuborilişi noto‘g‘ri.');
  if (actor.role === 'hr' && input.audience !== 'staff') throw new BadRequestException('HR faqat xodimlarga e’lon yuboradi.');

  // Superadmin va bosh menejer markaziy: hamma filialga yoki bittasiga; HR — xodimlarga, istalgan filial.
  const filialId = input.filialId ?? null;

  let roles: string[] | null = null;
  if (input.audience !== 'students' && input.roles?.length) {
    const unique = [...new Set(input.roles)];
    const bad = unique.filter((role) => !(TARGET_ROLES as readonly string[]).includes(role));
    if (bad.length) throw new BadRequestException(`Noma’lum rol: ${bad.join(', ')}`);
    roles = unique;
  }
  return { audience: input.audience, filialId, roles };
}

/** E'lonni muallifi yoki superadmin o'chiradi. */
export function canDelete(actor: { id: number; role: string }, row: { createdBy: number | null }): boolean {
  return actor.role === 'superadmin' || row.createdBy === actor.id;
}
