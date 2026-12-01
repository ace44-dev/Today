import { SetMetadata } from '@nestjs/common';

/** `publisher` — nashriyot/tipografiya xodimi (kitoblarni bosib chiqaradi). */
export const STAFF_ROLES = ['admin', 'manager', 'examiner', 'publisher'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Tizimga kira oladigan barcha rollar. O'qituvchi (`teacher`) maktab moduli
 * (`school`) orqali yaratiladi va xodimlar (`STAFF_ROLES`) ro'yxatiga kirmaydi.
 */
export const LOGIN_ROLES = [...STAFF_ROLES, 'teacher'] as const;
export type AppRole = (typeof LOGIN_ROLES)[number];

export const ROLES_KEY = 'roles';

/** Marshrutga kira oladigan rollar. Ko'rsatilmasa, faqat admin kira oladi. */
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
