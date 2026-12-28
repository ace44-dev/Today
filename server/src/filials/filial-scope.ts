import { ForbiddenException } from '@nestjs/common';

/** Rolning filialga munosabati: markaziy rollar hamma filialni ko'radi, qolganlari faqat o'ziniki. */
export const CENTRAL_ROLES = ['superadmin', 'warehouse', 'publisher', 'author', 'hr', 'head_teacher', 'sales'] as const;
/** Markaziy, lekin xohlasa bitta filialga biriktiriladigan rollar (sotuvchi: hamma lidni ko'radi, hisobotda filiali ko'rinadi). */
export const OPTIONAL_FILIAL_ROLES = ['sales'] as const;
export const isOptionalFilialRole = (role: string) => (OPTIONAL_FILIAL_ROLES as readonly string[]).includes(role);
/** Bosh menejer va bosh moliyachi — har filialda bittadan. Filialga biriktirilmagan eski hisoblar (filial_id NULL) tahrirlanguncha hamma filialni ko'rishda davom etadi. */
export const BRANCH_HEAD_ROLES = ['head_manager', 'chief_accountant'] as const;
export const isBranchHeadRole = (role: string) => (BRANCH_HEAD_ROLES as readonly string[]).includes(role);
/** Faqat `yurist` bir nechta filialga biriktirilishi mumkin. */
export const MULTI_FILIAL_ROLES = ['yurist'] as const;
/** Filial tanlash majburiy rollar (markaziy bo'lmagan hamma xodim). */
export const FILIAL_ROLES = ['manager', 'head_manager', 'chief_accountant', 'examiner', 'accountant', 'teacher', 'support_teacher', 'tablet', 'branch', 'yurist', 'project_manager'] as const;

export const isCentralRole = (role: string) => (CENTRAL_ROLES as readonly string[]).includes(role);
export const isFilialRole = (role: string) => (FILIAL_ROLES as readonly string[]).includes(role);
export const isMultiFilialRole = (role: string) => (MULTI_FILIAL_ROLES as readonly string[]).includes(role);

export interface FilialScope {
  /** So'rov ko'radigan filiallar (tanlangan bitta yoki ruxsat etilgan hammasi). */
  ids: number[];
  /** Foydalanuvchi ruxsat etilgan hamma filial. */
  allowed: number[];
  /** `true` — tanlov "Barcha filiallar". */
  all: boolean;
  /** Yozuv yaratilganda ishlatiladigan filial; aniq bitta bo'lmasa `null` (filial so'rash kerak). */
  writeId: number | null;
}

/** `X-Filial` sarlavhasidan tanlovni ruxsat etilgan ro'yxat bilan solishtirib `FilialScope` yasaydi. */
export function buildScope(allowed: number[], header: string | undefined): FilialScope {
  const raw = (header ?? '').trim().toLowerCase();
  let ids = allowed;
  let all = true;
  if (raw && raw !== 'all') {
    const id = Number(raw);
    if (!Number.isInteger(id) || !allowed.includes(id)) {
      throw new ForbiddenException('Bu filial ma’lumotlariga ruxsatingiz yo‘q.');
    }
    ids = [id];
    all = allowed.length === 1;
  }
  return { ids, allowed, all, writeId: ids.length === 1 ? ids[0] : null };
}
