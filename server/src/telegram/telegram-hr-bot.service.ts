import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { HrSyncService } from '../hr/hr-sync.service.js';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

type TgMessage = {
  text?: string;
  from?: { id: number };
  contact?: { phone_number: string; user_id?: number };
  chat: { id: number };
};
type TgUpdate = { update_id: number; message?: TgMessage };
type TgResult<T> = { ok: boolean; result?: T; description?: string };

/** @TodayHRbot: xodimni telefon raqami bo'yicha bog'laydi va davomat Mini App'ini ochadi. */
@Injectable()
export class TelegramHrBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramHrBotService.name);
  private running = false;
  private offset = 0;
  private readonly bootStamp = Date.now().toString(36);

  constructor(private readonly config: ConfigService, private readonly dataSource: DataSource, private readonly sync: HrSyncService) {}

  onModuleInit() {
    if (!this.config.get<string>('TELEGRAM_HR_BOT_TOKEN')) {
      this.logger.warn('HR bot token yöq; HR bot öçiq.');
      return;
    }
    if (!this.appUrl()) this.logger.warn('HR Mini App manzili HTTPS bölişi kerak; tugma öçiq.');
    this.running = true;
    void this.poll();
    void this.configureProfile();
  }

  onModuleDestroy() {
    this.running = false;
  }

  private async poll() {
    while (this.running) {
      try {
        const updates = await this.call<TgUpdate[]>('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message'] });
        for (const update of updates ?? []) {
          this.offset = update.update_id + 1;
          try {
            await this.handle(update.message);
          } catch (error) {
            this.logger.error(`HR bot xabari qayta işlanmadi: ${this.errorMessage(error)}`);
          }
        }
      } catch (error) {
        if (this.running) {
          this.logger.error(`HR bot aloqasi uzildi: ${this.errorMessage(error)}`);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }
    }
  }

  private async handle(message?: TgMessage) {
    if (!message?.chat || !message.from) return;

    if (message.text?.startsWith('/start')) {
      const known = await this.dataSource.query(
        `SELECT trim(concat_ws(' ', last_name, first_name)) AS "fullName" FROM employees
         WHERE telegram_user_id = $1 AND status <> 'dismissed' LIMIT 1`,
        [String(message.from.id)],
      );
      if (known.length) {
        await this.sendApp(message.chat.id, `Qaytganingiz bilan, <b>${this.escape(known[0].fullName as string)}</b>!\n\nDavomatni pastdagi tugma orqali belgilang.`);
        return;
      }
      await this.sendContactPrompt(message.chat.id);
      return;
    }

    if (!message.contact) return;
    if (message.contact.user_id !== message.from.id) {
      await this.sendText(message.chat.id, 'Iltimos, özingizning Telegram raqamingizni ulaşing.');
      return;
    }
    const lastNine = message.contact.phone_number.replace(/\D/g, '').slice(-9);
    if (lastNine.length !== 9) {
      await this.sendText(message.chat.id, 'Telefon raqami notöğri körinişda. Qayta yuboring.');
      return;
    }

    // Yangi qo'shilgan hisoblar (o'qituvchi, menejer…) uchun karta va telefon raqami shu zahoti tayyorlanadi.
    await this.sync.syncUsers().catch((error: unknown) => this.logger.warn(`HR sinxronlash: ${(error as Error).message}`));
    const matches = await this.dataSource.query(
      `SELECT id, trim(concat_ws(' ', last_name, first_name)) AS "fullName", telegram_user_id AS "telegramUserId"
       FROM employees
       WHERE status <> 'dismissed' AND phone IS NOT NULL AND right(regexp_replace(phone, '[^0-9]', '', 'g'), 9) = $1
       LIMIT 2`,
      [lastNine],
    );
    if (!matches.length) {
      await this.sendText(message.chat.id, 'Bu raqam xodimlar röyxatida topilmadi. HR bölimiga murojaat qiling: karta içida telefon raqamingiz bölişi kerak.');
      return;
    }
    if (matches.length > 1) {
      await this.sendText(message.chat.id, 'Bu raqam bir neçta xodim kartasida bor. HR bölimi bilan boğlaning.');
      return;
    }

    const employee = matches[0] as { id: number; fullName: string };
    try {
      const linked = await this.dataSource.query(
        `UPDATE employees SET telegram_user_id = $1, updated_at = now()
         WHERE id = $2 AND (telegram_user_id IS NULL OR telegram_user_id = $1) RETURNING id`,
        [String(message.from.id), employee.id],
      );
      if (!linked.length) {
        await this.sendText(message.chat.id, 'Bu xodim kartasi boşqa Telegram hisobiga ulangan. HR bölimi yordam berişi kerak.');
        return;
      }
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        await this.sendText(message.chat.id, 'Bu Telegram hisobi boşqa xodim kartasiga ulangan. HR bölimi bilan boğlaning.');
        return;
      }
      throw error;
    }
    await this.sendApp(message.chat.id, `✅ Raqamingiz tasdiqlandi, <b>${this.escape(employee.fullName)}</b>.\n\nEndi davomatni pastdagi tugma orqali belgilaysiz.`);
  }

  private async sendContactPrompt(chatId: number) {
    const text = [
      '<b>Today HR</b> ga xuş kelibsiz!',
      '',
      'Kelgan va ketgan vaqtingizni belgilaş uçun avval <b>«Raqamni ulaşiş»</b> tugmasini bosing. Raqamingiz xodim kartasidagi raqam bilan soliştiriladi.',
    ].join('\n');
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { keyboard: [[{ text: '📱 Raqamni ulaşiş', request_contact: true }]], resize_keyboard: true, is_persistent: true },
    });
  }

  private async sendApp(chatId: number, text: string) {
    const url = this.appUrl();
    if (!url) {
      await this.sendText(chatId, `${text}\n\nMini App manzili sozlanmagan. Administrator HTTPS manzil kiritişi kerak.`);
      return;
    }
    // Doimiy klaviatura tugmasi orqali ochilgan Mini App imzolangan initData olmaydi (kirish ishlamaydi),
    // shuning uchun xabar ichidagi (inline) tugma ishlatiladi. Eski «Raqamni ulaşiş» klaviaturasi ham yig'iştiriladi.
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { inline_keyboard: [[{ text: 'Davomatni oçiş', web_app: { url } }]] },
    });
    await this.call('sendMessage', { chat_id: chatId, text: '⬆️ Davomat uçun yuqoridagi tugmani bosing.', reply_markup: { remove_keyboard: true } }).catch(() => undefined);
  }

  private async sendText(chatId: number, text: string) {
    await this.call('sendMessage', { chat_id: chatId, text });
  }

  private async configureProfile() {
    try {
      await this.call('setMyCommands', { commands: [{ command: 'start', description: 'Boşlaş va davomatni oçiş' }] });
      await this.call('setMyShortDescription', { short_description: 'Today HR: ishga kelgan va ketgan vaqtni belgilaş.' });
      await this.call('setMyDescription', { description: 'Today HR: ishga kelganingizda va ketayotganingizda selfi bilan davomatni belgilang. Boşlaş uçun «Start» tugmasini bosing.' });
      // Menyu tugmasi manzilning yo'lini (/telegram/hr) saqlamaydi va bosh sahifani ochib, o'qituvchi paneliga tushiradi.
      // Shuning uchun u o'chiriladi; Mini App «Davomatni oçiş» tugmasi orqali ochiladi (u to'liq manzilni saqlaydi).
      await this.call('setChatMenuButton', { menu_button: { type: 'commands' } });
    } catch (error) {
      this.logger.warn(`HR bot profilini sozlab bölmadi: ${this.errorMessage(error)}`);
    }
  }

  /** `TELEGRAM_HR_WEBAPP_URL`, yo'q bo'lsa o'qituvchi Mini App manzilining o'sha domenidagi `/telegram/hr`. */
  private appUrl(): string | undefined {
    const explicit = this.config.get<string>('TELEGRAM_HR_WEBAPP_URL')?.trim();
    const base = explicit || this.config.get<string>('TELEGRAM_WEBAPP_URL')?.trim();
    if (!base) return undefined;
    try {
      const parsed = new URL(base);
      if (parsed.protocol !== 'https:') return undefined;
      if (!explicit) parsed.pathname = '/telegram/hr';
      parsed.search = `?v=${this.bootStamp}`;
      return parsed.toString();
    } catch {
      return undefined;
    }
  }

  private async call<T = unknown>(method: string, payload: Record<string, unknown>): Promise<T> {
    const token = this.config.getOrThrow<string>('TELEGRAM_HR_BOT_TOKEN');
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35_000),
    });
    const result = (await response.json()) as TgResult<T>;
    if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} sörovi bajarilmadi.`);
    return result.result as T;
  }

  private escape(value: string) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'noma’lum xato';
  }
}
