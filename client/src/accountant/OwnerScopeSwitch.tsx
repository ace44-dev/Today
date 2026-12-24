import { getUserRole } from '../services/auth';
import { getOwnerScope, setOwnerScope, type OwnerScope } from '../services/ownerScopeStore';

const OPTIONS: { value: OwnerScope; label: string; hint: string }[] = [
  { value: 'mine', label: 'Faqat meniki', hint: 'Faqat o‘zimga biriktirilgan guruh va o‘quvçilar' },
  { value: 'all', label: 'Butun markaz', hint: 'Filialdagi hamma o‘quvçi va guruh (hamkasb kelmaganda uning o‘quvçisidan ham tölov olaman)' },
];

/**
 * Moliyachi topbaridagi ko'rish doirasi tanlagichi. "Butun markaz" tanlansa hamma ro'yxat (tölovlar, qarzdorlar, guruhlar, o'quvchilar)
 * filialdagi hamma o'quvchini ko'rsatadi, shunda hamkasbi kelmagan bo'lsa uning o'quvchisidan ham oylik tölovni qabul qilish mumkin.
 * Tanlov saqlanadi va sahifa yangilanadi (ma'lumotlar qayta yuklansin uchun).
 */
export default function OwnerScopeSwitch() {
  if (getUserRole() !== 'accountant') return null;
  const current = getOwnerScope();
  return (
    <div role="group" aria-label="Ko‘rish doirasi" className="inline-flex rounded-full border border-gray-200 bg-white p-0.5 text-xs font-semibold">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          title={option.hint}
          aria-pressed={current === option.value}
          onClick={() => { if (current !== option.value) { setOwnerScope(option.value); window.location.reload(); } }}
          className={`rounded-full px-3 py-1.5 transition ${current === option.value ? 'bg-green-600 text-white' : 'text-gray-600 hover:text-green-700'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
