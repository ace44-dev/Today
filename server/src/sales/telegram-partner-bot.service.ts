import { BadRequestException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PartnersService } from './partners.service.js';
import { cardDigits, formatSum, maskCard, partnerSiteLink } from './partner-bot-logic.js';
import { partnerTelegram } from './partner-telegram.js';

type TgUser = { id: number; first_name?: string; last_name?: string };
type TgMessage = {
  text?: string;
  from?: TgUser;
  contact?: { phone_number: string; user_id?: number; first_name?: string; last_name?: string };
  chat: { id: number };
};
type TgCallback = { id: string; from: TgUser; data?: string; message?: { chat: { id: number } } };
type TgUpdate = { update_id: number; message?: TgMessage; callback_query?: TgCallback };

const BTN = {
  add: '📝 Öquvchi qöşiş',
  link: '🔗 Havolam',
  stats: '👥 Öquvchilarim',
  wallet: '💰 Hamyon',
  payout: '💸 Pulni oliş',
  help: 'ℹ️ Qanday işlaydi',
} as const;

const MENU = {
  keyboard: [[{ text: BTN.add }], [{ text: BTN.stats }, { text: BTN.link }], [{ text: BTN.wallet }, { text: BTN.payout }], [{ text: BTN.help }]],
  resize_keyboard: true,
  is_persistent: true,
};

/**
 * @todayhamkorbot: hamkor raqamini ulab ro'yxatdan o'tadi, shaxsiy havolasini oladi, chaqirgan odamlari va
 * hamyonini ko'radi, pulni naqd yoki kartaga so'raydi. Mukofot va to'lov xabarlari ham shu botga keladi.
 */
@Injectable()
export class TelegramPartnerBotService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TelegramPartnerBotService.name);
  private running = false;
  private offset = 0;
  /** Karta raqamini kutayotgan hamkorlar (Telegram id → hamkor id). Qayta ishga tushsa, qaytadan so'raladi. */
  private readonly awaitingCard = new Map<string, number>();
  /** Mini App keshini yangilash uchun: har qayta ishga tushishda o'zgaradi. */
  private readonly bootStamp = Date.now().toString(36);

  constructor(private readonly config: ConfigService, private readonly partners: PartnersService) {}

  onModuleInit() {
    if (!this.config.get<string>('TELEGRAM_PARTNER_BOT_TOKEN')) {
      this.logger.warn('Hamkor bot tokeni yöq; hamkor bot öçiq.');
      return;
    }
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
        const updates = await partnerTelegram<TgUpdate[]>('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message', 'callback_query'] });
        for (const update of updates ?? []) {
          this.offset = update.update_id + 1;
          try {
            if (update.callback_query) await this.handleCallback(update.callback_query);
            else await this.handle(update.message);
          } catch (error) {
            this.logger.error(`Hamkor bot xabari qayta işlanmadi: ${this.errorMessage(error)}`);
          }
        }
      } catch (error) {
        if (this.running) {
          this.logger.error(`Hamkor bot aloqasi uzildi: ${this.errorMessage(error)}`);
          await new Promise((resolve) => setTimeout(resolve, 3000));
        }
      }
    }
  }

  private async handle(message?: TgMessage) {
    if (!message?.chat || !message.from) return;
    const chatId = message.chat.id;
    const tgId = String(message.from.id);

    if (message.contact) return this.onContact(message, tgId);

    const partner = await this.partners.byTelegram(tgId);
    if (!partner) return this.sendContactPrompt(chatId);
    if (!partner.isActive) return this.send(chatId, 'Hamkorligingiz töxtatilgan. Savollar bölsa, sotuv bölimiga qöng‘iroq qiling.');

    const text = message.text?.trim() ?? '';
    if (this.awaitingCard.has(tgId) && !Object.values(BTN).includes(text as never) && !text.startsWith('/')) {
      const card = cardDigits(text);
      if (!card) return this.send(chatId, 'Karta raqami 16 ta raqamdan iborat bölişi kerak. Masalan: 8600 1234 5678 9012');
      this.awaitingCard.delete(tgId);
      return this.payout(chatId, partner.id, 'card', card);
    }
    this.awaitingCard.delete(tgId);

    switch (text) {
      case BTN.add: return this.sendAddForm(chatId);
      case BTN.link: return this.sendLink(chatId, partner.slug);
      case BTN.stats: return this.sendStats(chatId, partner.id);
      case BTN.wallet: return this.sendWallet(chatId, partner.id);
      case BTN.payout: return this.askPayout(chatId, partner.id);
      case BTN.help: return this.sendHelp(chatId, partner.id);
      default:
        return this.send(chatId, `Salom, <b>${this.escape(partner.fullName)}</b>! Kerakli bölimni pastdagi tugmalardan tanlang.`, MENU);
    }
  }

  private async onContact(message: TgMessage, tgId: string) {
    const chatId = message.chat.id;
    const contact = message.contact!;
    if (contact.user_id !== message.from!.id) return this.send(chatId, 'Iltimos, özingizning Telegram raqamingizni ulaşing.');
    const fullName = [contact.first_name, contact.last_name].filter(Boolean).join(' ') || [message.from!.first_name, message.from!.last_name].filter(Boolean).join(' ');
    const result = await this.partners.linkTelegram({ telegramUserId: tgId, phone: contact.phone_number, fullName });
    if (result.status === 'bad_phone') return this.send(chatId, 'Telefon raqami notöğri körinişda. Qayta yuboring.');
    if (result.status === 'inactive') return this.send(chatId, 'Bu raqam bilan hamkorlik töxtatilgan. Sotuv bölimiga murojaat qiling.');
    if (result.status === 'taken') return this.send(chatId, 'Bu raqam boşqa Telegram hisobiga ulangan. Sotuv bölimiga murojaat qiling.');
    const partner = result.partner!;
    const greeting = result.status === 'created'
      ? `✅ Siz hamkor böldingiz, <b>${this.escape(partner.fullName)}</b>!\nSotuv bölimi tez orada siz bilan boğlanadi.`
      : `✅ Raqamingiz tasdiqlandi, <b>${this.escape(partner.fullName)}</b>!`;
    await this.send(chatId, `${greeting}\n\nPastdagi «${BTN.link}» tugmasidan shaxsiy havolangizni oling va tanişlaringizga yuboring.`, MENU);
    await this.sendLink(chatId, partner.slug);
    const anketa = this.appButton('📝 Hamkorlik anketasini töldiriş', 'add');
    if (anketa) await this.send(chatId, 'Oxirgi qadam: qisqa hamkorlik anketasini töldiring (ism, tuğilgan yil, manzil, kasb va iş joyi). Bir daqiqa vaqt oladi.', anketa);
  }

  private async handleCallback(query: TgCallback) {
    const chatId = query.message?.chat.id;
    await partnerTelegram('answerCallbackQuery', { callback_query_id: query.id }).catch(() => undefined);
    if (!chatId) return;
    const tgId = String(query.from.id);
    const partner = await this.partners.byTelegram(tgId);
    if (!partner?.isActive) return;
    if (query.data === 'pay:cash') return this.payout(chatId, partner.id, 'cash', null);
    if (query.data === 'pay:card') {
      this.awaitingCard.set(tgId, partner.id);
      return this.send(chatId, 'Karta raqamingizni yuboring (16 ta raqam). Masalan: 8600 1234 5678 9012');
    }
  }

  /**
   * Mini App manzili: TELEGRAM_PARTNER_WEBAPP_URL, bo'lmasa boshqa Mini App manzilining domeniga /telegram/partner.
   * Telegram faqat HTTPS manzilni ochadi.
   */
  private appUrl(view: 'add' | 'list'): string | undefined {
    const explicit = this.config.get<string>('TELEGRAM_PARTNER_WEBAPP_URL')?.trim();
    const base = explicit || this.config.get<string>('TELEGRAM_HR_WEBAPP_URL')?.trim() || this.config.get<string>('TELEGRAM_WEBAPP_URL')?.trim();
    if (!base) return undefined;
    try {
      const parsed = new URL(base);
      if (parsed.protocol !== 'https:') return undefined;
      if (!explicit) parsed.pathname = '/telegram/partner';
      parsed.search = `?v=${this.bootStamp}&view=${view}`;
      return parsed.toString();
    } catch {
      return undefined;
    }
  }

  /** Inline web_app tugma: faqat shunda Mini App imzolangan initData oladi. */
  private appButton(text: string, view: 'add' | 'list') {
    const url = this.appUrl(view);
    return url ? { inline_keyboard: [[{ text, web_app: { url } }]] } : undefined;
  }

  private async sendAddForm(chatId: number) {
    const button = this.appButton('📝 Anketani oçiş', 'add');
    if (!button) return this.send(chatId, `Öquvchi qöşiş hozircha işlamayapti. «${BTN.link}» orqali havolangizni yuboring.`, MENU);
    await this.send(chatId, [
      '📝 <b>Öquvchi qöşiş</b>',
      '',
      'Öquvchining ism-familiyasi, telefoni, qiziqayotgan fani va qaysi filialga qaçon kelmoqçiligini kiriting. Sotuv bölimi u bilan özi boğlanadi.',
      'Öquvchi markazga özi kelib qolsa ham, sizniki bölib qoladi.',
    ].join('\n'), button);
  }

  private async sendLink(chatId: number, slug: string) {
    const link = partnerSiteLink(this.config.get<string>('PUBLIC_SITE_URL'), slug);
    const share = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('Today Ta‘lim öquv markaziga yoziliş uçun ariza qoldiring:')}`;
    await this.send(chatId, [
      '🔗 <b>Sizning shaxsiy havolangiz</b>',
      '',
      `<code>${this.escape(link)}</code>`,
      '',
      'Şu havola orqali ariza qoldirgan odamlar sizniki hisoblanadi. Ular öqişga yozilib, birinchi oyni tölaşsa, hamyoningizga mukofot tuşadi.',
    ].join('\n'), { inline_keyboard: [[{ text: '📤 Ulaşiş', url: share }]] });
  }

  private async sendStats(chatId: number, partnerId: number) {
    const s = await this.partners.botSummary(partnerId);
    await this.send(chatId, [
      '👥 <b>Öquvchilaringiz</b>',
      '',
      `Siz qöşgan yoki havolangiz orqali kelgan: <b>${s.funnel.leads}</b>`,
      `Markazga keldi: <b>${s.funnel.visited}</b>`,
      `Öqişga yozildi: <b>${s.funnel.registered}</b>`,
      `Birinchi oyni töladi (mukofot yozildi): <b>${s.paidLeads}</b>`,
    ].join('\n'), this.appButton('👥 Röyxatni oçiş', 'list'));
  }

  private async sendWallet(chatId: number, partnerId: number) {
    const s = await this.partners.botSummary(partnerId);
    const lines = [
      '💰 <b>Hamyon</b>',
      '',
      `Jami yozilgan: <b>${formatSum(s.wallet.earned)}</b>`,
      `Olingan: <b>${formatSum(s.wallet.paid)}</b>`,
      `Hozir olish mumkin: <b>${formatSum(s.wallet.balance)}</b>`,
    ];
    if (s.payout) lines.push('', `⏳ Sörovingiz kassada: ${s.payout.method === 'card' ? `kartaga (${maskCard(s.payout.card!)})` : 'naqd'}.`);
    if (s.lastRewards.length) {
      lines.push('', '<b>Oxirgi mukofotlar</b>');
      for (const r of s.lastRewards) lines.push(`• ${this.escape(r.leadName)}: ${formatSum(r.amount)}${r.paidAt ? ' (olingan)' : ''}`);
    }
    await this.send(chatId, lines.join('\n'));
  }

  private async askPayout(chatId: number, partnerId: number) {
    const s = await this.partners.botSummary(partnerId);
    if (s.payout) return this.send(chatId, `⏳ Sörovingiz kassaga yuborilgan: ${formatSum(s.payout.amount)}. Tölangaç, şu yerga xabar keladi.`);
    if (s.wallet.balance <= 0) return this.send(chatId, 'Hamyonda hozircha pul yöq. Havolangiz orqali kelgan odam birinchi oyni tölagaç, mukofot yoziladi.');
    await this.send(chatId, `Hamyonda <b>${formatSum(s.wallet.balance)}</b> bor. Pulni qanday olasiz?`, {
      inline_keyboard: [[{ text: '💵 Naqd (markazdan)', callback_data: 'pay:cash' }, { text: '💳 Kartaga', callback_data: 'pay:card' }]],
    });
  }

  private async payout(chatId: number, partnerId: number, method: 'cash' | 'card', card: string | null) {
    try {
      const { amount } = await this.partners.requestPayout(partnerId, method, card);
      const how = method === 'card'
        ? `Kassir <b>${formatSum(amount)}</b> ni kartangizga (${maskCard(card!)}) ötkazadi.`
        : `<b>${formatSum(amount)}</b> ni markazdagi kassadan naqd olasiz. Kelişdan oldin qöng‘iroq qiling.`;
      await this.send(chatId, `✅ Sörovingiz kassaga yuborildi.\n${how}\nTölangaç, şu yerga xabar keladi.`, MENU);
    } catch (error) {
      if (error instanceof BadRequestException) return this.send(chatId, error.message, MENU);
      throw error;
    }
  }

  private async sendHelp(chatId: number, partnerId: number) {
    const s = await this.partners.rewardFor(partnerId);
    await this.send(chatId, [
      'ℹ️ <b>Hamkorlik qanday işlaydi</b>',
      '',
      `1. «${BTN.add}» orqali öquvchi ma'lumotini özingiz kiriting yoki «${BTN.link}» dan shaxsiy havolangizni tanişlaringizga yuboring.`,
      '2. Sotuv bölimi ular bilan boğlanadi. Öquvchi markazga özi kelib qolsa ham sizniki hisoblanadi.',
      `3. Odam öqişga yozilib, birinchi oyni tölasa, hamyoningizga${s > 0 ? ` <b>${formatSum(s)}</b>` : ''} mukofot yoziladi.`,
      `4. Pulni istalgan payt «${BTN.payout}» orqali naqd yoki kartaga söraysiz.`,
      '',
      'O‘z farzandingiz yoki özingiz uçun mukofot yozilmaydi.',
    ].join('\n'), MENU);
  }

  private async sendContactPrompt(chatId: number) {
    await this.send(chatId, [
      '<b>Today Hamkor</b> ga xuş kelibsiz!',
      '',
      'Tanişlaringizni Today Ta‘lim öquv markaziga taklif qiling: ular öqişga yozilib, birinchi oyni tölaşsa, sizga mukofot tuşadi.',
      '',
      'Boşlaş uçun <b>«Raqamni ulaşiş»</b> tugmasini bosing.',
    ].join('\n'), { keyboard: [[{ text: '📱 Raqamni ulaşiş', request_contact: true }]], resize_keyboard: true, is_persistent: true });
  }

  private async send(chatId: number, html: string, replyMarkup?: Record<string, unknown>) {
    await partnerTelegram('sendMessage', { chat_id: chatId, text: html, parse_mode: 'HTML', disable_web_page_preview: true, ...(replyMarkup ? { reply_markup: replyMarkup } : {}) });
  }

  private async configureProfile() {
    try {
      await partnerTelegram('setMyCommands', { commands: [{ command: 'start', description: 'Boşlaş va menyuni oçiş' }] });
      await partnerTelegram('setMyShortDescription', { short_description: 'Today Hamkor: tanişlaringizni taklif qiling va mukofot oling.' });
      await partnerTelegram('setMyDescription', { description: 'Today Ta‘lim hamkorlik dasturi: shaxsiy havolangiz orqali kelgan öquvçi birinchi oyni tölasa, hamyoningizga mukofot tuşadi. Pulni naqd yoki kartaga olasiz. Boşlaş uçun «Start» ni bosing.' });
    } catch (error) {
      this.logger.warn(`Hamkor bot profilini sozlab bölmadi: ${this.errorMessage(error)}`);
    }
  }

  private escape(value: string) {
    return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private errorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'noma’lum xato';
  }
}
