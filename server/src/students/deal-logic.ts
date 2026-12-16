export type DealDecision = 'agreed' | 'declined';
export const DEAL_NOTE_MAX = 300;
export const DECLINE_NOTE_MIN = 3;

/** Moliyachi qarorini tekshiradi: rad etishda sabab majburiy, izoh 300 belgigacha. */
export function validateDeal(decision: unknown, rawNote: unknown): { decision: DealDecision; note: string } {
  if (decision !== 'agreed' && decision !== 'declined') {
    throw new Error('Qaror “kelişildi” yoki “rad etdi” bölişi kerak.');
  }
  const note = typeof rawNote === 'string' ? rawNote.trim() : '';
  if (note.length > DEAL_NOTE_MAX) throw new Error(`Izoh ${DEAL_NOTE_MAX} belgidan oşmasin.`);
  if (decision === 'declined' && note.length < DECLINE_NOTE_MIN) throw new Error('Rad etiş sababini yozing.');
  return { decision, note };
}

/** Menejer guruhga qo'yayotganda kelishuv holatiga qarab ogohlantirish (bloklamaydi). */
export function dealWarning(dealStatus: string | null | undefined): string | null {
  if (dealStatus === 'agreed') return null;
  if (dealStatus === 'declined') return 'Moliyaçi bu öquvçi bilan kelişa olmagan (rad etilgan).';
  return 'Moliyaçi hali bu öquvçi bilan kelişmagan.';
}
