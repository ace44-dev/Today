/**
 * Filialga bog'liq bo'lmagan, butun tizimga taalluqli superadmin bo'limlari (kurslar, ro'yxatlar, sayt, sozlamalar,
 * do'kon katalogi, kitoblar katalogi, kurs rejasi). Ularda qo'shilgan narsa hamma filialga ta'sir qiladi.
 */
const GLOBAL_PAGE = /(?:^|\/)(?:courses|site|lists|settings|shop|books|course-plans)(?:\/|$)/;

export const isGlobalPage = (pathname: string): boolean => GLOBAL_PAGE.test(pathname);
