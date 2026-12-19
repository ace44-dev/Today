import { useEffect, useState } from 'react';
import { CircleAlert, LoaderCircle, Play } from 'lucide-react';
import { getSpeakingRecording } from '../services/examEventsApi';
import { secondaryButton } from './ui';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Imtihonchi uchun: o'quvchi javobining ovoz yozuvi. Yozuv yopiq fayl, shuning uchun bosilganda token bilan yuklanadi
 * (har baholash oynasi ochilganda hamma yozuvni emas, faqat tinglanayotganini).
 */
export default function SpeakingRecordingPlayer({ sittingId, questionId, durationSec }: { sittingId: number; questionId: number; durationSec: number | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Oyna yopilganda yoki yozuv almashganda vaqtinchalik manzil bo'shatiladi.
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function load() {
    setLoading(true); setError('');
    try {
      setUrl(URL.createObjectURL(await getSpeakingRecording(sittingId, questionId)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Yozuvni yuklab bölmadi.');
    } finally {
      setLoading(false);
    }
  }

  if (url) return <audio className="exam-grade-audio" src={url} controls autoPlay aria-label="O‘quvchi javobi yozuvi" />;
  return (
    <div className="exam-grade-recording">
      <button type="button" className={secondaryButton} onClick={() => void load()} disabled={loading}>
        {loading ? <><LoaderCircle size={15} className="is-spinning" /> Yuklanmoqda…</> : <><Play size={15} /> Yozuvni tinglash{durationSec ? ` (${clock(durationSec)})` : ''}</>}
      </button>
      {error && <span className="exam-grade-error" role="alert"><CircleAlert size={15} /> {error}</span>}
    </div>
  );
}
