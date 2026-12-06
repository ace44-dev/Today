import type { TeacherGroup } from '../services/teacherApi';

const DAY_LABELS = ['Du', 'Se', 'Cho', 'Pay', 'Ju', 'Sha', 'Ya'];

/** Guruhning eng yaqin darsi: "Bugun 17:01", "Ertaga 09:00", "Du 16:00". */
export function nextLessonText(schedule: TeacherGroup['schedule'], now = new Date()) {
  const today = now.getDay() === 0 ? 7 : now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best: { ahead: number; slot: TeacherGroup['schedule'][number] } | null = null;
  for (const slot of schedule) {
    const start = Number(slot.start_time.slice(0, 2)) * 60 + Number(slot.start_time.slice(3, 5));
    const end = Number(slot.end_time.slice(0, 2)) * 60 + Number(slot.end_time.slice(3, 5));
    let days = (slot.day_of_week - today + 7) % 7;
    if (days === 0 && nowMinutes >= end) days = 7;
    const ahead = days * 1440 + start;
    if (!best || ahead < best.ahead) best = { ahead, slot };
  }
  if (!best) return null;
  const time = best.slot.start_time.slice(0, 5);
  const days = Math.floor(best.ahead / 1440);
  const live = days === 0 && nowMinutes >= Number(best.slot.start_time.slice(0, 2)) * 60 + Number(best.slot.start_time.slice(3, 5));
  if (live) return { label: 'Hozir davom etmoqda', soon: true };
  if (days === 0) return { label: `Bugun ${time}`, soon: true };
  if (days === 1) return { label: `Ertaga ${time}`, soon: false };
  return { label: `${DAY_LABELS[best.slot.day_of_week - 1]} ${time}`, soon: false };
}
