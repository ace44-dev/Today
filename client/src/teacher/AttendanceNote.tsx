import { Clock, Lock, UserCheck } from 'lucide-react';
import { attendanceNote, useNow } from './attendanceWindow';
import type { AttendanceWindow } from '../services/teacherApi';
import './attendance-note.css';

/** Davomat muddati haqida banner: veb jurnalda ham, Telegram ilovada ham ishlatiladi. */
export default function AttendanceNote({ window: win, className = '' }: { window: AttendanceWindow | undefined | null; className?: string }) {
  const now = useNow();
  const note = attendanceNote(win, now);
  if (!note) return null;
  const Icon = note.tone === 'locked' ? Lock : note.tone === 'staff' ? UserCheck : Clock;
  return <p className={`att-note is-${note.tone} ${className}`.trim()} role={note.tone === 'locked' || note.tone === 'urgent' ? 'alert' : 'status'}>
    <Icon size={16} aria-hidden="true" /><span>{note.text}</span>
  </p>;
}
