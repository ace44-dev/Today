/**
 * Faqat mock bosqichi uchun: Telegram WebApp'ning `localStorage`i saytnikidan alohida,
 * shuning uchun u yerda sinab ko'rish uchun namunaviy ma'lumot qo'shiladi.
 * Backend ulanganda bu fayl va unga bog'liq tugma o'chiriladi.
 */
import { addResult } from './resultsStore';
import { completeEvent, createEvent, getEventsState, takeRole } from './eventsStore';
import { createThread } from '../messages/messagesStore';

const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const todayIso = () => new Date().toISOString().slice(0, 10);
const plusDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

export function seedDemoData(teacherId: number, teacherName: string): void {
  const tag = Math.random().toString(36).slice(2, 6).toUpperCase();
  const file = { name: 'namuna.png', mime: 'image/png', size: 70, dataUrl: PIXEL };
  addResult({ teacherId, teacherName, studentName: `Namuna O‘quvchi ${tag}`, groupName: '', typeId: 'ielts', score: '6.5', organization: 'British Council', certificateNo: `DEMO-${tag}-1`, examDate: todayIso(), note: '', file });
  addResult({ teacherId, teacherName, studentName: `Namuna O‘quvchi ${tag}`, groupName: '', typeId: 'cefr', score: 'B2', organization: 'Cambridge', certificateNo: `DEMO-${tag}-2`, examDate: todayIso(), note: '', file });

  const roles = [{ name: 'Boshlovchi', kpi: 8, slots: 1 }, { name: 'Hakam', kpi: 6, slots: 2 }];
  createEvent({ title: `Ochiq eshiklar kuni (${tag})`, description: 'Namunaviy tadbir', date: todayIso(), time: '10:00', place: 'Katta zal', roles, createdBy: 'Demo' });
  const done = getEventsState().events[0];
  if (done) { takeRole(done.id, done.roles[0].id, teacherId, teacherName); completeEvent(done.id); }
  createEvent({ title: `Bitiruv bayrami (${tag})`, description: 'Faol tadbir — rol band qilib ko‘ring', date: plusDays(5), time: '15:00', place: 'Aktlar zali', roles, createdBy: 'Demo' });

  createThread({ kind: 'general', subject: 'Namuna murojaat', text: 'Assalomu alaykum, bu namunaviy xabar.', teacherId, teacherName, author: { side: 'teacher', name: teacherName, roleLabel: 'O‘qituvchi' } });
}
