export interface SentLine { book_id: number; quantity: number }
export interface ReceivedLine { bookId: string; quantity: number }
export interface Counted { bookId: number; sent: number; got: number }

export class ReceivingError extends Error {}

/**
 * Qabulda sanalgan sonlarni tekshiradi. `received` berilmasa hammasi to'liq keldi deb olinadi.
 * Yuborilmagan kitob yoki yuborilgandan ko'p son rad etiladi; kamomad bo'lsa sabab (`note`) shart.
 */
export function countReceived(sent: SentLine[], received: ReceivedLine[] | undefined, note: string | undefined): { lines: Counted[]; shortage: number } {
  const given = new Map<number, number>();
  for (const line of received ?? []) {
    const bookId = Number(line.bookId);
    if (!sent.some((item) => item.book_id === bookId)) throw new ReceivingError('Bu yuborma tarkibida bunday kitob yo‘q.');
    given.set(bookId, (given.get(bookId) ?? 0) + line.quantity);
  }
  const lines = sent.map((item) => ({ bookId: item.book_id, sent: item.quantity, got: given.get(item.book_id) ?? item.quantity }));
  for (const line of lines) {
    if (line.got > line.sent) throw new ReceivingError('Yuborilganidan ko‘p keldi deb yozib bo‘lmaydi.');
  }
  const shortage = lines.reduce((sum, line) => sum + (line.sent - line.got), 0);
  if (shortage > 0 && (note ?? '').trim().length < 3) throw new ReceivingError('Kamomad bor: sababini yozing.');
  return { lines, shortage };
}
