import { useEffect, useState } from 'react';
import { Section, Sheet } from '../telegram/mobile/ui';
import { getStudentAnnouncements, type StudentAnnouncement } from './studentApi';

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
      setItems(rows);
      // Ko'rsatilgan zahoti "ko'rildi" deb eslab qolinadi; "Yangi" belgisi faqat shu ochilishda turadi.
      if (rows[0]) localStorage.setItem(SEEN_KEY, String(rows[0].id));
    }).catch(() => undefined);
  }, []);

  if (!items.length) return null;
  const card = (item: StudentAnnouncement, clamp: boolean) => (
    <article key={item.id} className={`st-ann${clamp ? ' is-clamp' : ''}`}>
      <span className="st-ann-head"><b>{item.title}</b>{item.id > seen && <i className="st-ann-new">Yangi</i>}</span>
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
