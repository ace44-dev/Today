import { describe, expect, it } from 'vitest';
import { countReceived, ReceivingError } from './receiving.js';

const sent = [{ book_id: 1, quantity: 10 }, { book_id: 2, quantity: 5 }];

describe('qabulda kamomad', () => {
  it('son berilmasa hammasi töliq keldi', () => {
    const result = countReceived(sent, undefined, undefined);
    expect(result.shortage).toBe(0);
    expect(result.lines.map((line) => line.got)).toEqual([10, 5]);
  });

  it('kamomad sababsiz rad etiladi', () => {
    expect(() => countReceived(sent, [{ bookId: '1', quantity: 8 }], '')).toThrow(ReceivingError);
    expect(() => countReceived(sent, [{ bookId: '1', quantity: 8 }], '  ')).toThrow('sababini');
  });

  it('kamomad sabab bilan qabul qilinadi, aytilmagan kitob töliq keladi', () => {
    const result = countReceived(sent, [{ bookId: '1', quantity: 8 }], 'Quti yirtilgan');
    expect(result.shortage).toBe(2);
    expect(result.lines).toEqual([{ bookId: 1, sent: 10, got: 8 }, { bookId: 2, sent: 5, got: 5 }]);
  });

  it('yuborilganidan köp yoki begona kitob rad etiladi', () => {
    expect(() => countReceived(sent, [{ bookId: '1', quantity: 11 }], 'x')).toThrow('köp');
    expect(() => countReceived(sent, [{ bookId: '9', quantity: 1 }], 'x')).toThrow('yöq');
  });

  it('hammasi yetib kelmasa ham (0 ta) sabab bilan yoziladi', () => {
    const result = countReceived(sent, [{ bookId: '1', quantity: 0 }, { bookId: '2', quantity: 0 }], 'Yetib kelmadi');
    expect(result.shortage).toBe(15);
  });
});
