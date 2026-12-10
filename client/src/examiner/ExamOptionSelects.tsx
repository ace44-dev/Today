import { MIN_CORRECT_CHOICES, TIME_LIMIT_CHOICES, type ExamOptions } from './useExamDesk';

/** Imtihonchi: o'quvchiga vaqt chegarasi va daraja shartini belgilaydi. */
export default function ExamOptionSelects({ value, name, onChange, className }: {
  value: ExamOptions;
  name: string;
  onChange: (patch: Partial<ExamOptions>) => void;
  className?: string;
}) {
  return <span style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
    <select className={className} value={value.time} onChange={(event) => onChange({ time: Number(event.target.value) })} aria-label={`${name} uchun test vaqti`} title="Test uchun vaqt">
      {TIME_LIMIT_CHOICES.map((minutes) => <option key={minutes} value={minutes}>{minutes ? `${minutes} daqiqa` : 'Vaqtsiz'}</option>)}
    </select>
    <select className={className} value={value.min} onChange={(event) => onChange({ min: Number(event.target.value) })} aria-label={`${name} uchun daraja sharti`} title="Har 10 ta savolda shuncha to‘g‘ri javob bo‘lmasa test to‘xtaydi">
      {MIN_CORRECT_CHOICES.map((count) => <option key={count} value={count}>Kamida {count} ta to‘g‘ri</option>)}
    </select>
  </span>;
}
