import { SetMetadata } from '@nestjs/common';

/**
 * `publisher` — nashriyot/tipografiya xodimi (kitoblarni bosib chiqaradi).
 * `warehouse` — ombor mudiri (filiallar so'rovini qabul qiladi, tipografiyaga buyurtma beradi).
 * `branch` — filialdagi kitob buyurtmachisi (ombor mudiridan kitob so'raydi).
 * `tablet` — imtihon plansheti akkaunti (faqat o'z planshet paneliga kiradi; test savollarini oladi va javob yuboradi).
 * `yurist` — yuridik bo'lim xodimi (moliyadan kelgan shikoyatlarni hal qiladi).
 * `support_teacher` — yordamchi o'qituvchi: o'quvchi kelmagan darslarni o'tib beradi va shu dars puli unga hisoblanadi.
 * `accountant` — buxgalter (to'lovlar, qarzdorlar, xarajatlar va moliyaviy xulosa).
 * `hr` — kadrlar bo'limi: xodimlar kartasi, davomat va smenalar (markaziy rol).
 * `head_manager` — bosh menejer: hamma filial menejerlari, qabul va guruhlar ustidan nazorat (markaziy rol).
 * `chief_accountant` — bosh moliyachi: hamma filial moliyasi, moliyachilar KPI va rejasi (markaziy rol).
 * `project_manager` — loyihalar menejeri: davlat loyihalari (2+6, UzEdu, Vaucher) o'quvchilari, davomati va sverkasi.
 * `head_teacher` — head teacher: o'qituvchilar, kurs rejasi, guruhlar va akademik sifat nazorati (markaziy rol).
 */
export const STAFF_ROLES = [
  'superadmin',
  'manager',
  'examiner',
  'publisher',
  'teacher',
  'author',
  'warehouse',
  'branch',
  'tablet',
  'yurist',
  'accountant',
  'support_teacher',
  'hr',
  'head_manager',
  'chief_accountant',
  'head_teacher',
  'sales',
  'project_manager',
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Tizimga kira oladigan xodim rollari (email+parol orqali). */
export const LOGIN_ROLES = STAFF_ROLES;

/** JWT'da uchraydigan barcha rollar (`student` alohida kod+parol bilan kiradi). */
export const APP_ROLES = [...STAFF_ROLES, 'student'] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const ROLES_KEY = 'roles';

/** Marshrutga kira oladigan rollar. Ko'rsatilmasa, faqat admin kira oladi. */
export const Roles = (...roles: AppRole[]) => SetMetadata(ROLES_KEY, roles);
