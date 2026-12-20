import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Hech bir AI provayder javob bermadi (yoki hech biri sozlanmagan). Chaqiruvchi o'z xabarini ko'rsatadi. */
export class AiUnavailableError extends Error {}

export interface AiChatRequest {
  system: string;
  user: string;
  maxTokens: number;
  timeoutMs: number;
  /** Bitta provayderda urinishlar soni (tarmoq uzilishi, 429, 5xx da). Standart 2. */
  attempts?: number;
  /** false qaytarsa javob yaroqsiz hisoblanadi va keyingi (zaxira) provayderga o'tiladi. */
  accept?: (content: string) => boolean;
}

interface Provider {
  name: string;
  url: string;
  key: string;
  model: string;
  /** Fikrlovchi modellarda max_tokens fikrlash tokenlarini ham o'z ichiga oladi: JSON uzilib qolmasligi uchun zaxira. */
  extraTokens: number;
}

/** Hammasi OpenAI-mos `chat/completions` (Gemini ham shunday endpoint beradi), shuning uchun so'rov shakli bir xil. */
const KNOWN = {
  deepseek: { url: 'https://api.deepseek.com/chat/completions', keyVar: 'DEEPSEEK_API_KEY', modelVar: 'AI_MODEL_DEEPSEEK', model: 'deepseek-chat', extraTokens: 0 },
  gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', keyVar: 'GEMINI_API_KEY', modelVar: 'AI_MODEL_GEMINI', model: 'gemini-3.5-flash', extraTokens: 2000 },
} as const;

type ProviderName = keyof typeof KNOWN;

/** Javob JSON obyekti ekanini tekshiradi (`accept` uchun). */
export function isJsonObject(content: string): boolean {
  try {
    const value: unknown = JSON.parse(content);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

/**
 * Barcha AI so'rovlari shu yerdan o'tadi. `AI_PROVIDERS` (vergul bilan, standart `deepseek,gemini`) tartibida
 * kaliti bor provayderlar sinaladi: birinchisi ishlamasa, keyingisiga o'tiladi.
 */
@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name);

  /** Qayta urinishlar orasidagi kutish (test uchun o'zgartiriladi). */
  protected retryDelayMs = 1500;

  constructor(private readonly config: ConfigService) {}

  isConfigured(): boolean {
    return this.providers().length > 0;
  }

  /** Sozlangan provayderlar nomlari (diagnostika uchun). */
  providerNames(): string[] {
    return this.providers().map((provider) => `${provider.name}:${provider.model}`);
  }

  async chat(request: AiChatRequest): Promise<string> {
    const providers = this.providers();
    if (providers.length === 0) throw new AiUnavailableError('AI sozlanmagan.');
    let lastError = 'noma\'lum';
    for (const [index, provider] of providers.entries()) {
      try {
        return await this.callProvider(provider, request);
      } catch (cause) {
        lastError = cause instanceof Error ? cause.message : 'noma\'lum';
        const code = (cause as { cause?: { code?: string } }).cause?.code;
        const next = providers[index + 1];
        this.logger.warn(`AI (${provider.name}) ishlamadi: ${lastError}${code ? ` [${code}]` : ''}${next ? `; zaxira provayder: ${next.name}` : ''}`);
      }
    }
    throw new AiUnavailableError(lastError);
  }

  private providers(): Provider[] {
    const order = (this.config.get<string>('AI_PROVIDERS') ?? 'deepseek,gemini').split(',').map((name) => name.trim().toLowerCase());
    const result: Provider[] = [];
    for (const name of order) {
      if (!(name in KNOWN) || result.some((provider) => provider.name === name)) continue;
      const known = KNOWN[name as ProviderName];
      const key = this.config.get<string>(known.keyVar);
      if (!key) continue;
      result.push({ name, url: known.url, key, model: this.config.get<string>(known.modelVar) || known.model, extraTokens: known.extraTokens });
    }
    return result;
  }

  private async callProvider(provider: Provider, request: AiChatRequest): Promise<string> {
    const attempts = request.attempts ?? 2;
    const transient = (status: number) => status === 429 || status >= 500;
    for (let attempt = 1; ; attempt += 1) {
      const last = attempt >= attempts;
      try {
        const response = await fetch(provider.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${provider.key}` },
          body: JSON.stringify({
            model: provider.model,
            temperature: 0,
            max_tokens: request.maxTokens + provider.extraTokens,
            response_format: { type: 'json_object' },
            messages: [{ role: 'system', content: request.system }, { role: 'user', content: request.user }],
          }),
          signal: AbortSignal.timeout(request.timeoutMs),
        });
        if (response.ok) {
          const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const content = payload.choices?.[0]?.message?.content ?? '';
          if (!content.trim() || (request.accept && !request.accept(content))) throw new Error('javob yaroqsiz');
          return content;
        }
        if (last || !transient(response.status)) throw new Error(`status ${response.status}`);
      } catch (cause) {
        // Yaroqsiz javob va yakuniy xatolar qayta urinilmaydi; faqat tarmoq uzilishi (fetch xatosi) uriniladi.
        const message = cause instanceof Error ? cause.message : '';
        if (last || message === 'javob yaroqsiz' || message.startsWith('status ')) throw cause;
      }
      // 3 ta urinishda kutish: retryDelayMs, keyin 2.5x. Qisqa tarmoq uzilishlari odatda bir necha soniyada tuzaladi.
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * (attempt === 1 ? 1 : 2.5)));
    }
  }
}
