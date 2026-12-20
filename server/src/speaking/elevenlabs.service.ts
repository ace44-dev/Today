import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const API = 'https://api.elevenlabs.io/v1';
/** ElevenLabs'ning tayyor (premade) ovozi: "Alice, Clear, Engaging Educator" (britaniya aksenti). Bepul tarifda ham ishlaydi. */
export const DEFAULT_VOICE_ID = 'Xb7hH8MSUJpSbSDYk0k2';
const MAX_TTS_CHARS = 1000;
const MAX_STT_BYTES = 25 * 1024 * 1024;

/** ElevenLabs: savolni ovozga o'giradi (TTS) va o'quvchi javobini matnga o'giradi (STT). Kalit faqat serverda. */
@Injectable()
export class ElevenLabsService {
  private readonly logger = new Logger(ElevenLabsService.name);

  constructor(private readonly config: ConfigService) {}

  get enabled(): boolean {
    return Boolean(this.config.get<string>('ELEVENLABS_API_KEY'));
  }

  get voiceId(): string {
    return this.config.get<string>('ELEVENLABS_VOICE_ID') || DEFAULT_VOICE_ID;
  }

  private key(): string {
    const key = this.config.get<string>('ELEVENLABS_API_KEY');
    if (!key) throw new ServiceUnavailableException('Ovoz xizmati sozlanmagan (ELEVENLABS_API_KEY).');
    return key;
  }

  /** Matnni MP3 ga o'giradi. */
  async speak(text: string): Promise<Buffer> {
    const clean = text.trim().slice(0, MAX_TTS_CHARS);
    if (!clean) throw new ServiceUnavailableException('Ovozga ögiriladigan matn böş.');
    const model = this.config.get<string>('ELEVENLABS_TTS_MODEL') || 'eleven_multilingual_v2';
    const key = this.key();
    const response = await this.send('TTS', () => fetch(`${API}/text-to-speech/${this.voiceId}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, model_id: model }),
      signal: AbortSignal.timeout(45_000),
    }));
    return Buffer.from(await response.arrayBuffer());
  }

  /** O'quvchi javobini (webm/mp4/mp3...) inglizcha matnga o'giradi. */
  async transcribe(audio: Buffer, mime: string): Promise<string> {
    if (audio.length === 0 || audio.length > MAX_STT_BYTES) throw new ServiceUnavailableException('Audio hajmi notöğri.');
    const form = new FormData();
    form.append('model_id', 'scribe_v1');
    form.append('language_code', 'en');
    form.append('tag_audio_events', 'false');
    form.append('file', new Blob([new Uint8Array(audio)], { type: mime || 'audio/webm' }), 'answer');
    const key = this.key();
    const response = await this.send('STT', () => fetch(`${API}/speech-to-text`, {
      method: 'POST',
      headers: { 'xi-api-key': key },
      body: form,
      signal: AbortSignal.timeout(120_000),
    }));
    const payload = (await response.json()) as { text?: unknown };
    return typeof payload.text === 'string' ? payload.text.trim() : '';
  }

  /** Vaqtinchalik xatoda (tarmoq uzilishi, 429, 5xx) 3 martagacha urinadi; boshqa xato (masalan 401, 422) darhol to'xtaydi. */
  protected retryDelayMs = 1000;

  private async send(where: 'TTS' | 'STT', make: () => Promise<Response>): Promise<Response> {
    for (let attempt = 1; ; attempt += 1) {
      const last = attempt === 3;
      let failure: unknown;
      try {
        const response = await make();
        if (response.ok) return response;
        const retryable = response.status === 429 || response.status >= 500;
        failure = await this.describe(response);
        if (!retryable || last) this.fail(where, failure);
      } catch (cause) {
        if (cause instanceof ServiceUnavailableException) throw cause;
        failure = (cause as { cause?: { code?: string } }).cause?.code ?? cause;
        if (last) this.fail(where, failure);
      }
      this.logger.debug(`ElevenLabs ${where} ${attempt}-urinish xato (${String(failure instanceof Error ? failure.message : failure)}), qayta uriniladi`);
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs * attempt));
    }
  }

  /** Javob holati va ElevenLabs xato kodi (masalan `invalid_api_key`): tanadan faqat kod olinadi, kalit hech qachon logga tushmaydi. */
  private async describe(response: Response): Promise<string> {
    const text = await response.text().catch(() => '');
    let code = '';
    try {
      const detail = (JSON.parse(text) as { detail?: { status?: unknown; code?: unknown } | unknown }).detail as { status?: unknown; code?: unknown } | undefined;
      code = String(detail?.status ?? detail?.code ?? '').replace(/[^\w.-]/g, '').slice(0, 60);
    } catch { /* JSON emas */ }
    return `status ${response.status}${code ? ` ${code}` : ''}`;
  }

  /** Xato matniga kalit yoki so'rov tanasi tushmaydi: faqat qayerda va qanday holatda. */
  private fail(where: 'TTS' | 'STT', cause: unknown): never {
    this.logger.warn(`ElevenLabs ${where} xato: ${cause instanceof Error ? cause.message : String(cause)}`);
    throw new ServiceUnavailableException('Ovoz xizmatiga ulanib bölmadi. Keyinroq urinib körin.');
  }
}
