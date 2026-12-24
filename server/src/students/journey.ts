export type JourneyKey = 'intake' | 'exam' | 'deal' | 'group' | 'firstLesson' | 'firstPayment';
export type JourneyState = 'done' | 'current' | 'waiting' | 'declined';

export type JourneyStep = {
  key: JourneyKey;
  label: string;
  owner: string;
  state: JourneyState;
  at: string | null;
  by: string | null;
  detail: string;
  overdue: boolean;
};

export type JourneyInput = {
  createdAt: string;
  registeredByName: string | null;
  status: string;
  subjects: string[];
  testResults: { subject: string; completed_at?: string }[];
  dealStatus: string;
  dealNote: string;
  dealAt: string | null;
  dealByName: string | null;
  groups: { name: string }[];
  joinedAt: string | null;
  firstLessonAt: string | null;
  firstPaymentAt: string | null;
};

/** Qadam shuncha kundan ko'p kutilsa "kechikdi" deb belgilanadi. */
export const OVERDUE_DAYS = { exam: 3, deal: 2, group: 2, firstLesson: 7, firstPayment: 7 } as const;

const DAY_MS = 86_400_000;
const daysSince = (iso: string | null | undefined, now: Date) =>
  iso ? Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS) : 0;

/** O'quvchi yo'li: 6 qadam, birinchi tugamagan qadam "current", qolganlari "waiting". Toza mantiq, bazaga tegmaydi. */
export function buildJourney(input: JourneyInput, now: Date = new Date()): { steps: JourneyStep[]; currentKey: JourneyKey | null } {
  const grouped = input.groups.length > 0;
  const results = input.testResults ?? [];
  const lastTestAt = results.map((r) => r.completed_at).filter((v): v is string => !!v).sort().pop() ?? null;
  const examDone = input.status === 'tested' || input.status === 'grouped'
    || (input.subjects.length > 0 && input.subjects.every((name) => results.some((r) => r.subject === name)));
  const dealDone = input.dealStatus === 'agreed' || grouped;

  const steps: (Omit<JourneyStep, 'state' | 'overdue'> & { done: boolean; declined?: boolean; since: string | null; limit: number })[] = [
    {
      key: 'intake', label: 'Anketa töldirildi', owner: 'Menejer', done: true, at: input.createdAt, by: input.registeredByName,
      detail: '', since: null, limit: 0,
    },
    {
      key: 'exam', label: 'Kiriş imtihoni', owner: 'Imtihonçi', done: examDone, at: examDone ? lastTestAt : null, by: null,
      detail: results.length > 0 ? results.map((r) => r.subject).join(', ') : 'Imtihonga hali kirmagan',
      since: input.createdAt, limit: OVERDUE_DAYS.exam,
    },
    {
      key: 'deal', label: 'Moliyaçi bilan suhbat (narx)', owner: 'Moliyaçi', done: dealDone, declined: input.dealStatus === 'declined' && !grouped,
      at: dealDone ? input.dealAt : null, by: input.dealByName,
      detail: input.dealStatus === 'declined' && !grouped ? `Rad etilgan${input.dealNote ? `: ${input.dealNote}` : ''}` : input.dealNote,
      since: lastTestAt ?? input.createdAt, limit: OVERDUE_DAYS.deal,
    },
    {
      key: 'group', label: 'Guruhga qöşildi', owner: 'Menejer', done: grouped, at: input.joinedAt, by: null,
      detail: input.groups.map((g) => g.name).join(', '),
      since: input.dealAt ?? lastTestAt ?? input.createdAt, limit: OVERDUE_DAYS.group,
    },
    {
      key: 'firstLesson', label: 'Birinçi dars', owner: 'Öqituvçi', done: !!input.firstLessonAt, at: input.firstLessonAt, by: null,
      detail: '', since: input.joinedAt, limit: OVERDUE_DAYS.firstLesson,
    },
    {
      key: 'firstPayment', label: 'Birinçi tölov', owner: 'Moliyaçi', done: !!input.firstPaymentAt, at: input.firstPaymentAt, by: null,
      detail: '', since: input.joinedAt, limit: OVERDUE_DAYS.firstPayment,
    },
  ];

  let currentFound = false;
  let currentKey: JourneyKey | null = null;
  const out: JourneyStep[] = steps.map((step) => {
    let state: JourneyState;
    if (step.done) state = 'done';
    else if (!currentFound) {
      currentFound = true;
      currentKey = step.key;
      state = step.declined ? 'declined' : 'current';
    } else state = 'waiting';
    const overdue = state === 'current' && !!step.since && daysSince(step.since, now) > step.limit;
    return { key: step.key, label: step.label, owner: step.owner, state, at: step.at, by: step.by, detail: step.detail, overdue };
  });
  return { steps: out, currentKey };
}
