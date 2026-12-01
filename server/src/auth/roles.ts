import { SetMetadata } from '@nestjs/common';

export const STAFF_ROLES = ['admin', 'manager', 'examiner', 'typography'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/**
 * Tizimga kira oladigan barcha rollar. O'qituvchi (`teacher`) xodimlar
 * ro'yxatiga kirmaydi: u maktab moduli (`school`) orqali yaratiladi.
 */
export const LOGIN_ROLES = [...STAFF_ROLES, 'teacher'] as const;
export type AppRole = (typeof LOGIN_ROLES)[number];

export const ROLES_KEY = 'roles';

/** Marshrutga kira oladigan rollar. Ko'rsatilmasa, faqat admin kira oladi. */
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
