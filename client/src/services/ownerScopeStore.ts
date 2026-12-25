/** Moliyachining ko'rish doirasi: `mine` — faqat o'ziga biriktirilganlar, `all` — butun markaz (hamkasbi kelmaganda uning o'quvchilaridan ham to'lov olish uchun). */
const SCOPE_KEY = 'today_owner_scope';

export type OwnerScope = 'mine' | 'all';

export function getOwnerScope(): OwnerScope {
  try {
    return localStorage.getItem(SCOPE_KEY) === 'all' ? 'all' : 'mine';
  } catch {
    return 'mine';
  }
}

export function setOwnerScope(value: OwnerScope): void {
  try {
    if (value === 'all') localStorage.setItem(SCOPE_KEY, 'all');
    else localStorage.removeItem(SCOPE_KEY);
  } catch {
    // Brauzer xotirasi yopiq bo'lsa tanlov saqlanmaydi.
  }
}

/** So'rovlarga qo'shiladigan sarlavha (faqat "butun markaz" tanlanganda). */
export function ownerScopeHeader(): Record<string, string> {
  return getOwnerScope() === 'all' ? { 'X-Owner-Scope': 'all' } : {};
}
