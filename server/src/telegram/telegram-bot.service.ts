import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { isPhoneStart, phoneDay, recordPhoneHandin } from '../attendance/phone-box.js';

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
      this.logger.warn('Telegram bot token yöq; bot polling öçiq.');
      return;
    }
    if (this.config.get<string>('TELEGRAM_WEBAPP_URL') && !this.webAppUrl()) {
      this.logger.warn('Telegram WebApp URL HTTPS manzil bölişi kerak; WebApp tugmasi öçiq.');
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
            this.logger.error(`Telegram xabari qayta işlanmadi: ${this.errorMessage(error)}`);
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

    // Telefon qutisi yonidagi QR: o'quvchi telefonini topshirdi.
    if (isPhoneStart(message.text)) {
      const done = await recordPhoneHandin(this.dataSource, String(message.from.id), phoneDay());
      if (done) {
        const time = new Date(done.handedAt).toLocaleTimeString('sv-SE', { timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit' });
        await this.sendHtml(message.chat.id, `✅ <b>Telefon topşirildi</b> · ${time}

${this.escapeHtml(done.fullName)}, darsdan keyin telefoningizni olişni unutmang.`);
      } else {
        await this.sendWebAppLink(message.chat.id, `Telefon topşirilgani yozilmadi: bu Telegram hisobi öquvçi kabinetiga ulanmagan.

Pastdagi tugma orqali kabinetingizga bir marta kiring, keyin quti yonidagi QR kodni yana skanerlang.`, botUrl);
      }
      return;
    }

    if (message.text?.startsWith('/start')) {
      const known = await this.dataSource.query(`
        SELECT u.full_name AS "fullName"
        FROM teachers t JOIN users u ON u.id = t.user_id
        WHERE t.telegram_user_id = $1 AND u.role = 'teacher' AND u.is_active = true
        LIMIT 1
      `, [String(message.from.id)]);
      if (known.length) {
        await this.sendWebAppLink(message.chat.id, `Qaytganingiz bilan, <b>${this.escapeHtml(known[0].fullName as string)}</b>!

Pastdagi tugma orqali kabinetni oçing — parol söralmaydi.`, botUrl);
        return;
      }
      await this.sendContactPrompt(message.chat.id, botUrl);
      return;
    }

    if (!message.contact) return;
    if (message.contact.user_id !== message.from.id) {
      await this.sendText(message.chat.id, 'Iltimos, özingizning Telegram raqamingizni ulaşing.');
      return;
    }

    const digits = message.contact.phone_number.replace(/\D/g, '');
    const lastNine = digits.slice(-9);
    if (lastNine.length !== 9) {
      await this.sendText(message.chat.id, 'Telefon raqami notöğri körinişda. Qayta yuboring.');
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
      await this.sendText(message.chat.id, 'Bu raqam öqituvçi profilida topilmadi. Administrator profilingizga telefon raqamingizni kiritişi kerak.');
      return;
    }
    if (matches.length > 1) {
      await this.sendText(message.chat.id, 'Bu raqam bir neçta profilga biriktirilgan. Administrator bilan boğlaning.');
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
        await this.sendText(message.chat.id, 'Öqituvçi profili boşqa Telegram hisobiga ulangan. Administrator yordam berişi kerak.');
        return;
      }
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        await this.sendText(message.chat.id, 'Bu Telegram hisobi boşqa öqituvçi profiliga ulangan. Administrator bilan boğlaning.');
        return;
      }
      throw error;
    }

    await this.sendWebAppLink(message.chat.id, `✅ Raqamingiz tasdiqlandi, <b>${this.escapeHtml(teacher.fullName)}</b>.

Endi pastdagi tugma orqali kabinetni parolsiz oçing.`, botUrl);
  }

  private async sendContactPrompt(chatId: number, webAppUrl?: string) {
    const text = [
      '<b>Today Ta’lim</b> ga xuş kelibsiz!',
      '',
      '<b>Öqituvçi</b> bölsangiz: <b>«Raqamni ulaşiş»</b> tugmasini bosing. Raqamingiz administrator kiritgan raqam bilan soliştiriladi va kabinet parolsiz oçiladi.',
      '',
      '<b>Öquvçi</b> bölsangiz: <b>«Kabinetni oçiş»</b> tugmasini bosing va öqituvçingizdan olgan kod bilan kiring.',
    ].join('\n');
    const keyboard: Record<string, unknown>[][] = [[{ text: '📱 Raqamni ulaşiş', request_contact: true }]];
    if (webAppUrl) keyboard.push([{ text: 'Kabinetni oçiş', web_app: { url: webAppUrl } }]);
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: { keyboard, resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Raqamni ulaşing yoki kabinetni oçing' },
    });
  }

  private async sendWebAppLink(chatId: number, text: string, webAppUrl?: string) {
    if (!webAppUrl) {
      await this.sendText(chatId, `${text}\n\nWebApp manzili sozlanmagan. Administrator bot sozlamasiga HTTPS manzil kiritişi kerak.`);
      return;
    }
    await this.call('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        keyboard: [[{ text: 'Kabinetni oçiş', web_app: { url: webAppUrl } }]],
        resize_keyboard: true,
        is_persistent: true,
      },
    });
  }

  private async sendText(chatId: number, text: string) {
    await this.call('sendMessage', { chat_id: chatId, text });
  }

  private async sendHtml(chatId: number, text: string) {
    await this.call('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML' });
  }

  /** Bot sahifasi: tavsif (chat ochilmasdan oldingi matn), qisqa tavsif va buyruqlar. */
  private async configureProfile() {
    try {
      await this.call('setMyCommands', { commands: [{ command: 'start', description: 'Boşlaş va kabinetni oçiş' }] });
      await this.call('setMyDescription', { description: 'Today Ta’lim: öqituvçilar uçun davomat, baho va jurnal, öquvçilar uçun baholar, uyga vazifa va coinlar. Boşlaş uçun «Start» ni bosing.' });
      await this.call('setMyShortDescription', { short_description: 'Today Ta’lim: davomat, baho, vazifa va coinlar bitta joyda.' });
    } catch (error) {
      this.logger.warn(`Bot profilini sozlab bölmadi: ${this.errorMessage(error)}`);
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
        menu_button: { type: 'web_app', text: 'Kabinetni oçiş', web_app: { url: hubUrl } },
      });
    } catch (error) {
      this.logger.warn(`Telegram menyu tugmasini sozlab bölmadi: ${this.errorMessage(error)}`);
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
    if (!response.ok || !result.ok) throw new Error(result.description || `Telegram ${method} sörovi bajarilmadi.`);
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
