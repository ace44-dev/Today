import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

type TelegramMessage = {
  text?: string;
  from?: { id: number; first_name?: string };
  contact?: { phone_number: string; user_id?: number };
  chat: { id: number };
};
type TelegramUpdate = { update_id: number; message?: TelegramMessage };
type TelegramApiResult<T> = { ok: boolean; result?: T; description?: string };

@Injectable()
export class TelegramBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramBotService.name);
  private running = false;
  private offset = 0;

  constructor(private readonly config: ConfigService, private readonly dataSource: DataSource) {}

  onModuleInit() {
    if (!this.config.get<string>('TELEGRAM_BOT_TOKEN')) {
      this.logger.warn('Telegram bot token yo‘q; bot polling o‘chiq.');
      return;
    }
    if (this.config.get<string>('TELEGRAM_WEBAPP_URL') && !this.webAppUrl()) {
      this.logger.warn('Telegram WebApp URL HTTPS manzil bo‘lishi kerak; WebApp tugmasi o‘chiq.');
    }
    this.running = true;
    void this.poll();
    void this.configureMenuButton();
    void this.configureProfile();
  }

  onModuleDestroy() {
    this.running = false;
  }

  private async poll() {
    while (this.running) {
      try {
        const updates = await this.call<TelegramUpdate[]>('getUpdates', {
          offset: this.offset,
          timeout: 25,
          allowed_updates: ['message'],
        });
        for (const update of updates ?? []) {
          this.offset = update.update_id + 1;
          try {
            await this.handleMessage(update.message);
          } catch (error) {
            this.logger.error(`Telegram xabari qayta ishlanmadi: ${this.errorMessage(error)}`);
          }
        }
      } catch (error) {
        if (this.running) {
          this.logger.error(`Telegram bot bilan aloqa uzildi: ${this.errorMessage(error)}`);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }
    }
  }

  private async handleMessage(message?: TelegramMessage) {
    if (!message?.chat || !message.from) return;
    const botUrl = this.hubUrl();

    if (message.text?.startsWith('/start')) {
      const known = await this.dataSource.query(`
        SELECT u.full_name AS "fullName"
        FROM teachers t JOIN users u ON u.id = t.user_id
        WHERE t.telegram_user_id = $1 AND u.role = 'teacher' AND u.is_active = true
        LIMIT 1
      `, [String(message.from.id)]);
      if (known.length) {
        await this.sendWebAppLink(message.chat.id, `Qaytganingiz bilan, <b>${this.escapeHtml(known[0].fullName as string)}</b>!

Pastdagi tugma orqali kabinetni oching — parol so‘ralmaydi.`, botUrl);
        return;
      }
      await this.sendContactPrompt(message.chat.id, botUrl);
      return;
    }

    if (!message.contact) return;
    if (message.contact.user_id !== message.from.id) {
      await this.sendText(message.chat.id, 'Iltimos, o‘zingizning Telegram raqamingizni ulashing.');
      return;
    }

    const digits = message.contact.phone_number.replace(/\D/g, '');
    const lastNine = digits.slice(-9);
    if (lastNine.length !== 9) {
      await this.sendText(message.chat.id, 'Telefon raqami noto‘g‘ri ko‘rinishda. Qayta yuboring.');
      return;
    }

    const matches = await this.dataSource.query(`
      SELECT t.id AS "teacherId", u.id AS "userId", u.full_name AS "fullName", t.telegram_user_id AS "telegramUserId"
      FROM teachers t JOIN users u ON u.id = t.user_id
      WHERE u.role = 'teacher' AND u.is_active = true AND u.phone IS NOT NULL
        AND right(regexp_replace(u.phone, '[^0-9]', '', 'g'), 9) = $1
      LIMIT 2
    `, [lastNine]);

    if (matches.length === 0) {
      await this.sendText(message.chat.id, 'Bu raqam o‘qituvchi profilida topilmadi. Administrator profilingizga telefon raqamingizni kiritishi kerak.');
      return;
    }
    if (matches.length > 1) {
      await this.sendText(message.chat.id, 'Bu raqam bir nechta profilga biriktirilgan. Administrator bilan bog‘laning.');
      return;
    }

    const teacher = matches[0] as { teacherId: number; userId: number; fullName: string; telegramUserId: string | null };
    try {
      const linked = await this.dataSource.query(`
        UPDATE teachers SET telegram_user_id = $1
        WHERE id = $2 AND (telegram_user_id IS NULL OR telegram_user_id = $1)
        RETURNING id
      `, [String(message.from.id), teacher.teacherId]);
      if (!linked.length) {
        await this.sendText(message.chat.id, 'O‘qituvchi profili boshqa Telegram hisobiga ulangan. Administrator yordam berishi kerak.');
        return;
      }
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        await this.sendText(message.chat.id, 'Bu Telegram hisobi boshqa o‘qituvchi profiliga ulangan. Administrator bilan bog‘laning.');
        return;
      }
      throw error;
    }

    await this.sendWebAppLink(message.chat.id, `✅ Raqamingiz tasdiqlandi, <b>${this.escapeHtml(teacher.fullName)}</b>.

Endi pastdagi tugma orqali kabinetni parolsiz oching.`, botUrl);
  }

  private async sendContactPrompt(chatId: number, webAppUrl?: string) {
    const text = [
      '<b>Today Ta’lim</b> ga xush kelibsiz!',
      '',
      '<b>O‘qituvchi</b> bo‘lsangiz: <b>«Raqamni ulashish»</b> tugmasini bosing. Raqamingiz administrator kiritgan raqam bilan solishtiriladi va kabinet parolsiz ochiladi.',
      '',
      '<b>O‘quvchi</b> bo‘lsangiz: <b>«Kabinetni ochish»</b> tugmasini bosing va o‘qituvchingizdan olgan kod bilan kiring.',
    ].join('\n');
    const keyboard: Record<string, unknown>[][] = [[{ text: '📱 Raqamni ulashish', request_contact: true }]];
    if (webAppUrl) keyboard.push([{ text: 'Kabinetni ochish', web_app: { url: webAppUrl } }]);
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { keyboard, resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Raqamni ulashing yoki kabinetni oching' },
    });
  }

  private async sendWebAppLink(chatId: number, text: string, webAppUrl?: string) {
    if (!webAppUrl) {
      await this.sendText(chatId, `${text}\n\nWebApp manzili sozlanmagan. Administrator bot sozlamasiga HTTPS manzil kiritishi kerak.`);
      return;
    }
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        keyboard: [[{ text: 'Kabinetni ochish', web_app: { url: webAppUrl } }]],
        resize_keyboard: true,
        is_persistent: true,
      },
    });
  }

  private async sendText(chatId: number, text: string) {
    await this.call('sendMessage', { chat_id: chatId, text });
  }

  /** Bot sahifasi: tavsif (chat ochilmasdan oldingi matn), qisqa tavsif va buyruqlar. */
  private async configureProfile() {
    try {
      await this.call('setMyCommands', { commands: [{ command: 'start', description: 'Boshlash va kabinetni ochish' }] });
      await this.call('setMyDescription', { description: 'Today Ta’lim: o‘qituvchilar uchun davomat, baho va jurnal, o‘quvchilar uchun baholar, uyga vazifa va coinlar. Boshlash uchun «Start» ni bosing.' });
      await this.call('setMyShortDescription', { short_description: 'Today Ta’lim: davomat, baho, vazifa va coinlar bitta joyda.' });
    } catch (error) {
      this.logger.warn(`Bot profilini sozlab bo‘lmadi: ${this.errorMessage(error)}`);
    }
  }

  private escapeHtml(value: string) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private async configureMenuButton() {
    const hubUrl = this.hubUrl();
    if (!hubUrl) return;
    try {
      await this.call('setChatMenuButton', {
        menu_button: { type: 'web_app', text: 'Kabinetni ochish', web_app: { url: hubUrl } },
      });
    } catch (error) {
      this.logger.warn(`Telegram menyu tugmasini sozlab bo‘lmadi: ${this.errorMessage(error)}`);
    }
  }

  private async call<T = unknown>(method: string, payload: Record<string, unknown>): Promise<T> {
    const token = this.config.getOrThrow<string>('TELEGRAM_BOT_TOKEN');
    const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(35_000),
    });
    const result = await response.json() as TelegramApiResult<T>;
    if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} so‘rovi bajarilmadi.`);
    return result.result as T;
  }

  private webAppUrl(): string | undefined {
    const configured = this.config.get<string>('TELEGRAM_WEBAPP_URL')?.trim();
    if (!configured) return undefined;
    try {
      const parsed = new URL(configured);
      return parsed.protocol === 'https:' ? parsed.toString() : undefined;
    } catch {
      return undefined;
    }
  }

  private readonly bootStamp = Date.now().toString(36);

  private hubUrl(): string | undefined {
    const teacher = this.webAppUrl();
    if (!teacher) return undefined;
    // ?v= — har ishga tushishda yangi manzil: Telegram eski nusxani keshdan ko‘rsatmasin.
    return `${teacher.replace(/\/telegram\/teacher\/?$/, '/telegram')}?v=${this.bootStamp}`;
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'noma’lum xato';
  }
}
