import { useEffect, useState } from 'react';
import { Section, Sheet } from '../telegram/mobile/ui';
import { eventWhen } from '../lib/eventWhen';
import { getStudentAnnouncements, type StudentAnnouncement } from './studentApi';

const KIND: Record<string, string> = { exam: 'Imtihon', event: 'Tadbir', meeting: 'Yig‘iliş' };
/** Yaqin imtihon va tadbirlar tepada (eng yaqini birinchi), keyin qolgan e'lonlar yangisidan. */
const ordered = (rows: StudentAnnouncement[]) => {
  const now = Date.now();
  const upcoming = rows.filter((r) => r.eventAt && new Date(r.eventAt).getTime() >= now)
    .sort((a, b) => new Date(a.eventAt!).getTime() - new Date(b.eventAt!).getTime());
  return [...upcoming, ...rows.filter((r) => !upcoming.includes(r))];
};

const SEEN_KEY = 'today_student_announcements_seen';
const dateLabel = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** O'quvchi bosh sahifasi: rahbariyat e'lonlari (oxirgi ikkitasi, qolgani "Hammasi"da). */
export default function StudentAnnouncements() {
  const [items, setItems] = useState<StudentAnnouncement[]>([]);
  const [all, setAll] = useState(false);
  const [seen] = useState(() => Number(localStorage.getItem(SEEN_KEY) ?? 0));

  useEffect(() => {
    getStudentAnnouncements().then((rows) => {
      setItems(ordered(rows));
      // Ko'rsatilgan zahoti "ko'rildi" deb eslab qolinadi; "Yangi" belgisi faqat shu ochilishda turadi.
      const newest = rows.reduce((max, r) => Math.max(max, r.id), 0);
      if (newest) localStorage.setItem(SEEN_KEY, String(newest));
    }).catch(() => undefined);
  }, []);

  if (!items.length) return null;
  const card = (item: StudentAnnouncement, clamp: boolean) => (
    <article key={item.id} className={`st-ann${clamp ? ' is-clamp' : ''}`}>
      <span className="st-ann-head"><b>{item.title}</b>{item.id > seen && <i className="st-ann-new">Yangi</i>}</span>
      {item.eventAt && item.kind && item.kind !== 'note' && (() => {
        const w = eventWhen(item.eventAt);
        return (
          <span className={`st-ann-when${w.past ? ' is-past' : w.soon ? ' is-soon' : ''}`}>
            <span className="st-ann-day"><b>{w.day}</b><small>{w.month}</small></span>
            <span><b>{KIND[item.kind]}: {w.rel}, {w.time}</b>{item.place && <small>📍 {item.place}</small>}</span>
          </span>
        );
      })()}
      <p>{item.body}</p>
      <small>{dateLabel(item.createdAt)}</small>
    </article>
  );
  return (
    <Section title="E’lonlar" aside={items.length > 2 ? <button type="button" className="m-link" onClick={() => setAll(true)}>Hammasi</button> : undefined}>
      {items.slice(0, 2).map((item) => card(item, true))}
      {all && <Sheet title="E’lonlar" subtitle="Öquv markaz rahbariyatidan" onClose={() => setAll(false)}>{items.map((item) => card(item, false))}</Sheet>}
    </Section>
  );
}
