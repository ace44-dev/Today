import { MIN_CORRECT_CHOICES, TIME_LIMIT_CHOICES, type ExamOptions } from './useExamDesk';

/** Imtihonchi: o'quvchiga vaqt chegarasi va daraja shartini belgilaydi. */
export default function ExamOptionSelects({ value, name, onChange, className }: {
  value: ExamOptions;
  name: string;
  onChange: (patch: Partial<ExamOptions>) => void;
  className?: string;
}) {
  return <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
    <select className={className} value={value.time} onChange={(event) => onChange({ time: Number(event.target.value) })} aria-label={`${name} uçun test vaqti`} title="Test uçun vaqt">
      {TIME_LIMIT_CHOICES.map((minutes) => <option key={minutes} value={minutes}>{minutes ? `${minutes} daqiqa` : 'Vaqtsiz'}</option>)}
    </select>
    <select className={className} value={value.min} onChange={(event) => onChange({ min: Number(event.target.value) })} aria-label={`${name} uçun daraja şarti`} title="Har 15 ta savolda şunça töğri javob bölmasa test töxtaydi">
      {MIN_CORRECT_CHOICES.map((count) => <option key={count} value={count}>Kamida {count} ta töğri</option>)}
    </select>
  </span>;
}
