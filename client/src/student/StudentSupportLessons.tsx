import { useCallback, useEffect, useState } from 'react';
import { Notice, Section } from '../telegram/mobile/ui';
import { haptic } from '../telegram/mobile/telegramChrome';
import { confirmSupportLesson, getStudentSupportLessons, type StudentSupportLesson } from './studentApi';

const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('.');

/** Support belgilagan darslar: o'quvchi javob beradi. "Boraman" deb kelmasa jeton ayriladi. */
export default function StudentSupportLessons() {
  const [items, setItems] = useState<StudentSupportLesson[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const load = useCallback(() => { getStudentSupportLessons().then((v) => { setItems(v); setError(''); }).catch((e: Error) => setError(e.message)); }, []);
  useEffect(load, [load]);

  if (!error && (!items || items.length === 0)) return null;
  const answer = async (id: number, value: 'yes' | 'no') => {
    setBusy(id);
    try { await confirmSupportLesson(id, value); haptic.success(); load(); }
    catch (e) { setError((e as Error).message); haptic.error(); } finally { setBusy(null); }
  };
  return (
    <Section title="Support darsi">
      {error && <Notice tone="error">{error}</Notice>}
      {items?.map((l) => (
        <div key={l.id} className="st-sp-mine" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span>
            <b>{dmy(l.scheduledDate)}{l.scheduledHour !== null ? `, ${String(l.scheduledHour).padStart(2, '0')}:00` : ''}{l.online ? ' · onlayn' : l.roomName ? ` · ${l.roomName}` : ''}</b>
            <small>{(l.kind === 'retake' ? l.topic : l.lessonTopic) || 'Mavzu'}{l.supportTeacherName ? ` · ${l.supportTeacherName}` : ''}</small>
            {l.online && l.meetLink && <small><a href={l.meetLink} target="_blank" rel="noreferrer" className="m-link">Darsga kiriş</a></small>}
          </span>
          {l.confirmStatus === 'yes' ? <small className="st-sp-note">Siz «Boraman» dedingiz. Kelmasangiz jeton ayriladi.</small>
            : l.confirmStatus === 'no' ? <small className="st-sp-note">Siz «Bora olmayman» dedingiz.</small>
            : (
              <span style={{ display: 'flex', gap: 12 }}>
                <button type="button" className="m-link" disabled={busy === l.id} onClick={() => void answer(l.id, 'yes')}>Boraman</button>
                <button type="button" className="m-link is-danger" disabled={busy === l.id} onClick={() => void answer(l.id, 'no')}>Bora olmayman</button>
              </span>
            )}
        </div>
      ))}
    </Section>
  );
}
