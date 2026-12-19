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
    if (!clean) throw new ServiceUnavailableException('Ovozga o\'giriladigan matn bo\'sh.');
    const model = this.config.get<string>('ELEVENLABS_TTS_MODEL') || 'eleven_multilingual_v2';
    const response = await fetch(`${API}/text-to-speech/${this.voiceId}?output_format=mp3_44100_64`, {
      method: 'POST',
      headers: { 'xi-api-key': this.key(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: clean, model_id: model }),
      signal: AbortSignal.timeout(45_000),
    }).catch((cause: unknown) => this.fail('TTS', cause));
    if (!response.ok) this.fail('TTS', `status ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }

  /** O'quvchi javobini (webm/mp4/mp3...) inglizcha matnga o'giradi. */
  async transcribe(audio: Buffer, mime: string): Promise<string> {
    if (audio.length === 0 || audio.length > MAX_STT_BYTES) throw new ServiceUnavailableException('Audio hajmi noto\'g\'ri.');
    const form = new FormData();
    form.append('model_id', 'scribe_v1');
    form.append('language_code', 'en');
    form.append('tag_audio_events', 'false');
    form.append('file', new Blob([new Uint8Array(audio)], { type: mime || 'audio/webm' }), 'answer');
    const response = await fetch(`${API}/speech-to-text`, {
      method: 'POST',
      headers: { 'xi-api-key': this.key() },
      body: form,
      signal: AbortSignal.timeout(120_000),
    }).catch((cause: unknown) => this.fail('STT', cause));
    if (!response.ok) this.fail('STT', `status ${response.status}`);
    const payload = (await response.json()) as { text?: unknown };
    return typeof payload.text === 'string' ? payload.text.trim() : '';
  }

  /** Xato matniga kalit yoki so'rov tanasi tushmaydi: faqat qayerda va qanday holatda. */
  private fail(where: 'TTS' | 'STT', cause: unknown): never {
    this.logger.warn(`ElevenLabs ${where} xato: ${cause instanceof Error ? cause.message : String(cause)}`);
    throw new ServiceUnavailableException('Ovoz xizmatiga ulanib bölmadi. Keyinroq urinib körin.');
  }
}
