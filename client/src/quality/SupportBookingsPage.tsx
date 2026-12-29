import { useEffect, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { ErrorNote } from '../admin/studentUi';
import { EmptyState, PageHeader } from '../admin/ui';
import { getMySupportBookings, type SupportBooking } from '../services/qualityApi';

const day = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
const hours = (h: number) => `${String(h).padStart(2, '0')}:00–${String(h + 1).padStart(2, '0')}:00`;

/** Support: o'quvchilar o'zi yozilgan vaqtlar (bugundan boshlab). */
export default function SupportBookingsPage() {
  const [items, setItems] = useState<SupportBooking[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { getMySupportBookings().then(setItems).catch((e: Error) => { setError(e.message); setItems([]); }); }, []);
  const groups = new Map<string, SupportBooking[]>();
  (items ?? []).forEach((b) => { const k = `${b.date}|${b.hour}`; groups.set(k, [...(groups.get(k) ?? []), b]); });
  return (
    <div className="space-y-4">
      <PageHeader icon={<CalendarClock size={20} />} title="Yozilgan öquvçilar" description="Öquvçilar kabinetdan siz işlaydigan soatlarga özi yoziladi." />
      <ErrorNote message={error} />
      {items && items.length === 0 && <EmptyState icon={<CalendarClock size={20} />} title="Hali yozilgan yöq" text="Öquvçilar sizning HR belgilagan smenangizdagi soatlarga kabinetdan yoziladi." />}
      <ul className="space-y-2">
        {[...groups.entries()].map(([k, list]) => (
          <li key={k} className="rounded-2xl border border-gray-200 bg-white p-3">
            <b className="text-gray-900">{day(list[0].date)} · {hours(list[0].hour)}</b>
            <span className="ml-2 text-sm text-gray-500">{list.length} ta öquvçi</span>
            <ul className="mt-1 text-sm text-gray-700">{list.map((b) => <li key={b.id}>{b.studentName}{b.groupName ? ` · ${b.groupName}` : ''}</li>)}</ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
