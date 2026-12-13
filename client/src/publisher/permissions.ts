import { getAdminUser } from '../services/auth'

/**
 * Nashriyot xodimi to'lovni o'zi yozmaydi va "yetkazildi"ni o'zi tasdiqlamaydi:
 * pul to'lagan va kitobni qabul qilgan tomon (markaz/ombor) shuni yozadi.
 */
export const isPublisherRole = () => getAdminUser()?.role === 'publisher'
