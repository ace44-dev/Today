import { Logger } from '@nestjs/common';

type Db = { query: (sql: string, params?: unknown[]) => Promise<any[]> };
const logger = new Logger('PartnerTelegram');

/** @todayhamkorbot API chaqiruvi. Token bo'lmasa (masalan test muhitida) hech narsa qilmaydi. */
export async function partnerTelegram<T = unknown>(method: string, payload: Record<string, unknown>, timeoutMs = 35_000): Promise<T | undefined> {
  const token = process.env.TELEGRAM_PARTNER_BOT_TOKEN?.trim();
  if (!token) return undefined;
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const result = (await response.json()) as { ok: boolean; result?: T; description?: string };
  if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} sörovi bajarilmadi.`);
  return result.result;
}

/**
 * Hamkor botga ulangan bo'lsa unga xabar yuboradi. Chat id shu yerda (tranzaksiya ichida ham) o'qiladi,
 * yuborish esa kutilmaydi: Telegram xatosi yoki sekinligi asosiy amalni to'xtatmaydi.
 */
export async function notifyPartnerTelegram(db: Db, partnerId: number, html: string): Promise<void> {
  if (!process.env.TELEGRAM_PARTNER_BOT_TOKEN?.trim()) return;
  let chatId: string | undefined;
  try {
    const [row] = await db.query(`SELECT telegram_user_id AS "chatId" FROM sales_partners WHERE id = $1 AND is_active`, [partnerId]);
    chatId = row?.chatId ?? undefined;
  } catch (error) {
    logger.warn(`Hamkor topilmadi: ${(error as Error).message}`);
    return;
  }
  if (!chatId) return;
  void partnerTelegram('sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML' })
    .catch((error: unknown) => logger.warn(`Hamkorga xabar yuborilmadi: ${(error as Error).message}`));
}
