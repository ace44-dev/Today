import { SetMetadata } from '@nestjs/common';

export const STAFF_ROLES = ['admin', 'manager', 'examiner', 'typography'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLES_KEY = 'roles';

/** Marshrutga kira oladigan rollar. Ko'rsatilmasa, faqat admin kira oladi. */
export const Roles = (...roles: StaffRole[]) => SetMetadata(ROLES_KEY, roles);
