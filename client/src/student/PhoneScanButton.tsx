import { useEffect, useState } from 'react';
import { Check, Loader2, ScanLine } from 'lucide-react';
import { haptic, telegram } from '../telegram/mobile/telegramChrome';
import { getStudentPhone, sendStudentPhone } from './studentApi';

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('sv-SE', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });

/**
 * Telefon qutisi: menyu o'rtasidagi ko'tarilgan tugma. O'quvchi bosadi, Telegram QR skaneri ochiladi,
 * quti yonidagi QR skanerlansa bugungi topshirish yoziladi. Bugun topshirilgan bo'lsa yashil va vaqt ko'rinadi.
 */
export default function PhoneScanButton({ onMessage }: { onMessage: (text: string, tone: 'ok' | 'error') => void }) {
  const [handedAt, setHandedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getStudentPhone().then((data) => { if (alive) setHandedAt(data.handedAt); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);

  async function send(code: string) {
    setBusy(true);
    try {
      const result = await sendStudentPhone(code);
      setHandedAt(result.handedAt);
      haptic.success();
      onMessage(`Telefon topşirildi · ${timeOf(result.handedAt)}. Darsdan keyin olişni unutmang.`, 'ok');
    } catch (cause) {
      haptic.error();
      onMessage(cause instanceof Error ? cause.message : 'Yozib bölmadi. Qayta urinib köring.', 'error');
    } finally { setBusy(false); }
  }

  function scan() {
    if (handedAt) { onMessage(`Bugun telefon topşirilgan · ${timeOf(handedAt)}.`, 'ok'); return; }
    const app = telegram();
    if (!app?.showScanQrPopup || (app.isVersionAtLeast && !app.isVersionAtLeast('6.4'))) {
      onMessage('QR skaner Telegram ilovasida işlaydi. Kabinetni Telegram orqali oçing.', 'error');
      return;
    }
    haptic.light();
    app.showScanQrPopup({ text: 'Telefon qutisi yonidagi QR kodni skanerlang' }, (text) => {
      void send(text);
      return true;
    });
  }

  const done = Boolean(handedAt);
  return <button type="button" className={`st-scan ${done ? 'is-done' : ''}`} onClick={scan} disabled={busy}
    aria-label={done ? `Telefon topşirilgan, ${timeOf(handedAt!)}` : 'Telefonni topşiriş: QR kodni skanerlaş'}>
    <span className="st-scan-orb">{busy ? <Loader2 size={26} className="st-spin" /> : done ? <Check size={28} strokeWidth={2.6} /> : <ScanLine size={26} strokeWidth={2.2} />}</span>
    <span className="st-scan-label">{done ? timeOf(handedAt!) : 'Telefon'}</span>
  </button>;
}
