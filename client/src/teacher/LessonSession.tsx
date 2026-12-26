import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, MapPin, Play, Square } from 'lucide-react';
import {
  endTeacherLesson, saveLessonReport, startTeacherLesson, uploadLessonPhoto,
  type LessonGeo, type TodayLessonItem,
} from '../services/teacherApi';
import { startLocation, stopLocation, waitCoords } from '../telegram/hr/hrDevice';
import { assetUrl } from '../services/siteApi';

const clock = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' }) : '');
const minus10 = (time: string) => {
  const total = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) - 10;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

async function currentGeo(): Promise<LessonGeo> {
  startLocation();
  const coords = await waitCoords(8000, 100);
  return coords ? { lat: coords.lat, lng: coords.lng, accuracy: Math.round(coords.accuracy) } : {};
}

/** Bitta dars uchun "Darsni boşladim" / "Darsni tugatdim" va kun oxirigacha yoziladigan hisobot. */
export default function LessonSession({ item, onChange }: { item: TodayLessonItem; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { state, lesson } = item;

  useEffect(() => {
    // Joylashuvni oldindan so'rab qo'yamiz: tugma bosilganda kutish qisqa bo'ladi.
    if (state !== 'ready' && state !== 'can_end') return;
    startLocation();
    // Sahifadan chiqilganda yoki dars holati o'zgarganda GPS kuzatuvi to'xtaydi (batareya).
    return () => stopLocation();
  }, [state]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try { await action(); onChange(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Bajarib bölmadi.'); }
    finally { setBusy(false); }
  }

  const start = () => run(async () => startTeacherLesson({ groupId: item.groupId, startTime: item.startTime, ...(await currentGeo()) }));
  const end = () => run(async () => lesson && endTeacherLesson(lesson.id, await currentGeo()));

  return <div className="tp-session">
    <div className="tp-session-row">
      {state === 'upcoming' && <>
        <button type="button" className="tp-btn" disabled><Play size={15} /> Darsni boşladim</button>
        <span className="tp-session-hint">{minus10(item.startTime)} dan ochiladi</span>
      </>}
      {state === 'ready' && <button type="button" className="tp-btn is-go" disabled={busy} onClick={start}>
        {busy ? <Loader2 size={15} className="tp-spin" /> : <Play size={15} />} Darsni boşladim
      </button>}
      {lesson?.startedAt && <span className={`tp-chip ${lesson.lateMin > 0 ? 'is-missing' : 'is-marked'}`}>
        Boşlandi {clock(lesson.startedAt)}{lesson.lateMin > 0 ? ` (${lesson.lateMin} daq keçikiş)` : ''}
      </span>}
      {state === 'running' && <>
        <button type="button" className="tp-btn" disabled><Square size={15} /> Darsni tugatdim</button>
        <span className="tp-session-hint">{item.endTime} dan keyin</span>
      </>}
      {state === 'can_end' && <button type="button" className="tp-btn is-primary" disabled={busy} onClick={end}>
        {busy ? <Loader2 size={15} className="tp-spin" /> : <Square size={15} />} Darsni tugatdim
      </button>}
      {lesson?.endedAt && <span className={`tp-chip ${lesson.endOutside ? 'is-missing' : 'is-marked'}`}>
        Tugatildi {clock(lesson.endedAt)}{lesson.endOutside ? ' · filialdan taşqarida' : ''}
      </span>}
      {state === 'missed' && <span className="tp-chip is-missing">Dars boşlanmadi</span>}
      {(state === 'ready' || state === 'can_end') && <span className="tp-session-hint"><MapPin size={12} /> Joylaşuv tekşiriladi</span>}
    </div>
    {error && <p className="tp-alert" role="alert">{error}</p>}
    {lesson?.startedAt && <LessonReport lessonId={lesson.id} text={lesson.reportText} photoUrl={lesson.reportPhotoUrl} savedAt={lesson.reportAt} onSaved={onChange} />}
  </div>;
}

function LessonReport({ lessonId, text, photoUrl, savedAt, onSaved }: { lessonId: number; text: string | null; photoUrl: string | null; savedAt: string | null; onSaved: () => void }) {
  const [draft, setDraft] = useState(text ?? '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(photoUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(!savedAt);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError('');
    try { setPhoto(await uploadLessonPhoto(file)); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Rasmni yuklab bölmadi.'); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true);
    setError('');
    try { await saveLessonReport(lessonId, { text: draft, photoUrl: photo }); setOpen(false); onSaved(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Saqlab bölmadi.'); }
    finally { setBusy(false); }
  }

  if (!open) {
    return <div className="tp-report is-saved">
      <div><b>Dars hisoboti</b> <small>yozildi {clock(savedAt)}</small></div>
      <p>{text}</p>
      {photoUrl && <img src={assetUrl(photoUrl)} alt="Dars hisoboti rasmi" />}
      <button type="button" className="tp-btn" onClick={() => setOpen(true)}>Özgartiriş</button>
    </div>;
  }
  return <div className="tp-report">
    <label htmlFor={`report-${lessonId}`}><b>Dars hisoboti</b> <small>bugun 24:00 gacha</small></label>
    <textarea id={`report-${lessonId}`} rows={3} maxLength={4000} value={draft} onChange={(event) => setDraft(event.target.value)}
      placeholder="Qaysi mavzu ötildi, nima qilindi, kim faol boldi" />
    {photo && <img src={assetUrl(photo)} alt="Yuklangan rasm" />}
    <div className="tp-session-row">
      <button type="button" className="tp-btn" onClick={() => fileRef.current?.click()}>
        <Camera size={15} /> {photo ? 'Rasmni almaştiriş' : 'Rasm qöşiş'}
      </button>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(event) => void pick(event.target.files?.[0])} />
      <button type="button" className="tp-btn is-primary" disabled={busy || !draft.trim()} onClick={save}>
        {busy && <Loader2 size={15} className="tp-spin" />} Hisobotni saqlaş
      </button>
    </div>
    {error && <p className="tp-alert" role="alert">{error}</p>}
  </div>;
}
