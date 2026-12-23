import type { CSSProperties } from 'react';

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

/**
 * 24 soatlik vaqt tanlash (HH:MM). Brauzerning `type="time"` maydoni qurilma tiliga qarab AM/PM ko'rsatadi,
 * bu esa 24 soatlik formatni talab qiladigan jadvallar uchun noqulay.
 */
export default function TimeInput({ value, onChange, className = '', ariaLabel, required = false }: {
  value: string; onChange: (value: string) => void; className?: string; ariaLabel?: string; required?: boolean;
}) {
  const [hh = '', mm = ''] = (value || '').split(':');
  const set = (h: string, m: string) => onChange(`${h || '00'}:${m || '00'}`);
  const style: CSSProperties = { minWidth: 56, flex: 1, paddingLeft: 8, paddingRight: 2 };
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={ariaLabel}>
      <select aria-label="Soat" required={required} value={hh.slice(0, 2)} style={style} className={className} onChange={(e) => set(e.target.value, mm.slice(0, 2))}>
        {!hh && <option value="" disabled>—</option>}
        {HOURS.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-gray-400">:</span>
      <select aria-label="Daqiqa" required={required} value={mm.slice(0, 2)} style={style} className={className} onChange={(e) => set(hh.slice(0, 2), e.target.value)}>
        {!mm && <option value="" disabled>—</option>}
        {MINUTES.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
    </div>
  );
}
