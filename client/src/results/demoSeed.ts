/**
 * Faqat mock bosqichi uchun: Telegram WebApp'ning `localStorage`i saytnikidan alohida,
 * shuning uchun u yerda sinab ko'rish uchun namunaviy xabar qo'shiladi (xabarlar bo'limi hali namuna rejimida).
 * Backend ulanganda bu fayl va unga bog'liq tugma o'chiriladi.
 */
import { createThread } from '../messages/messagesStore';

export function seedDemoData(teacherId: number, teacherName: string): void {
  createThread({ kind: 'general', subject: 'Namuna murojaat', text: 'Assalomu alaykum, bu namunaviy xabar.', teacherId, teacherName, author: { side: 'teacher', name: teacherName, roleLabel: 'O‘qituvchi' } });
}
