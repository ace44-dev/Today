/**
 * O'quvchining to'liq tarixi (ketganlar ro'yxatidan ochiladi): sotuv, ro'yxatdan o'tish, guruhlar, davomat va
 * menejer izohlari, support darslari, mavzu testlari, imtihonlar va to'lovlar — bitta xronologiyada.
 * Maqsad: o'quvchi ketganda ayb kimda ekanini (sotuv, menejer, o'qituvchi yoki o'quvchi) bir oynada ko'rish.
 */
export type HistoryKind = 'sale' | 'registered' | 'deal' | 'group_join' | 'departure' | 'transfer'
  | 'absent' | 'late' | 'makeup' | 'topic_test' | 'exam' | 'payment';

export interface HistoryEvent {
  at: string;
  kind: HistoryKind;
  title: string;
  detail: string | null;
  by: string | null;
  /** Kelmagan kun uchun: menejer izohi (yo'q bo'lsa null — bog'lanilmagan). */
  contactNote?: string | null;
  /** Support darsi holati. */
  makeupStatus?: 'open' | 'assigned' | 'done' | 'cancelled';
  /** Test yoki imtihondan o'tdimi. */
  passed?: boolean | null;
  amount?: number;
}

export interface HistorySummary {
  absent: number;
  late: number;
  /** Kelmagan kunlardan menejer izoh yozgani va yozmagani. */
  contacted: number;
  notContacted: number;
  makeupTotal: number;
  makeupDone: number;
  salesCalls: number;
  testsFailed: number;
  paid: number;
  lastPaymentAt: string | null;
}

/** Eng yangisi tepada; bir vaqtdagilar kiritilgan tartibda. */
export function sortHistory(events: HistoryEvent[]): HistoryEvent[] {
  return events.map((e, i) => [e, i] as const)
    .sort(([a, ai], [b, bi]) => (b.at < a.at ? -1 : b.at > a.at ? 1 : ai - bi))
    .map(([e]) => e);
}

export function summarizeHistory(events: HistoryEvent[]): HistorySummary {
  const of = (kind: HistoryKind) => events.filter((e) => e.kind === kind);
  const absent = of('absent');
  const makeups = of('makeup').filter((e) => e.makeupStatus !== 'cancelled');
  const payments = of('payment');
  return {
    absent: absent.length,
    late: of('late').length,
    contacted: absent.filter((e) => e.contactNote).length,
    notContacted: absent.filter((e) => !e.contactNote).length,
    makeupTotal: makeups.length,
    makeupDone: makeups.filter((e) => e.makeupStatus === 'done').length,
    salesCalls: of('sale').length,
    testsFailed: [...of('topic_test'), ...of('exam')].filter((e) => e.passed === false).length,
    paid: payments.reduce((s, e) => s + (e.amount ?? 0), 0),
    lastPaymentAt: payments.reduce<string | null>((m, e) => (m === null || e.at > m ? e.at : m), null),
  };
}
