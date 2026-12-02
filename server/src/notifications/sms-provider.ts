export interface SmsProvider {
  /** Provayder nomi (`notifications.provider` ustuniga yoziladi). */
  readonly name: string;
  /** true bo'lsa xabar haqiqatan jo'natiladi; false bo'lsa faqat jurnalga yoziladi. */
  readonly delivers: boolean;
  send(phone: string, message: string): Promise<void>;
}

/** Hech narsa jo'natmaydi; SMS provayder sozlanmaguncha standart. */
export class LogSmsProvider implements SmsProvider {
  readonly name = 'log';
  readonly delivers = false;
  async send(): Promise<void> {
    return;
  }
}

const ESKIZ_URL = 'https://notify.eskiz.uz/api';

/** Eskiz.uz SMS shlyuzi. Hisob ma'lumotlari bilan haqiqiy muhitda sinab ko'rilmagan. */
export class EskizSmsProvider implements SmsProvider {
  readonly name = 'eskiz';
  readonly delivers = true;
  private token: string | null = null;

  constructor(
    private readonly email: string,
    private readonly password: string,
    private readonly sender: string,
  ) {}

  private async login(): Promise<string> {
    const form = new FormData();
    form.set('email', this.email);
    form.set('password', this.password);
    const response = await fetch(`${ESKIZ_URL}/auth/login`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as { data?: { token?: string } };
    if (!response.ok || !body.data?.token) {
      throw new Error(`Eskiz login xatosi (HTTP ${response.status})`);
    }
    this.token = body.data.token;
    return this.token;
  }

  async send(phone: string, message: string): Promise<void> {
    const attempt = async (token: string) => {
      const form = new FormData();
      form.set('mobile_phone', phone);
      form.set('message', message);
      form.set('from', this.sender);
      return fetch(`${ESKIZ_URL}/message/sms/send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
        signal: AbortSignal.timeout(15_000),
      });
    };
    let response = await attempt(this.token ?? (await this.login()));
    if (response.status === 401) response = await attempt(await this.login());
    if (!response.ok) throw new Error(`Eskiz jo'natish xatosi (HTTP ${response.status})`);
  }
}

/** `SMS_PROVIDER` (log | eskiz) bo'yicha provayderni tanlaydi. */
export function createSmsProvider(env: NodeJS.ProcessEnv = process.env): SmsProvider {
  if (env.SMS_PROVIDER === 'eskiz') {
    if (!env.ESKIZ_EMAIL || !env.ESKIZ_PASSWORD) {
      throw new Error('SMS_PROVIDER=eskiz uchun ESKIZ_EMAIL va ESKIZ_PASSWORD kerak.');
    }
    return new EskizSmsProvider(env.ESKIZ_EMAIL, env.ESKIZ_PASSWORD, env.ESKIZ_FROM || '4546');
  }
  return new LogSmsProvider();
}
