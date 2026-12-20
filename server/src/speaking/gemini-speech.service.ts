import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const MAX_TTS_CHARS = 1000;
const MAX_ATTEMPTS = 2;
const DEFAULT_RATE = 24000;

/** Gemini qaytargan xom PCM (16 bit, mono) ni oddiy WAV faylga o'raydi: brauzer `<audio>` shuni o'ynaydi. */
export function pcmToWav(pcm: Buffer, sampleRate = DEFAULT_RATE): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16); // fmt bo'lagi hajmi
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/** Gemini ovozi: Speaking savolini o'qiydi (TTS). Asosiy provayder; xato bo'lsa ElevenLabs zaxira bo'ladi. */
@Injectable()
export class GeminiSpeechService {
  private readonly logger = new Logger(GeminiSpeechService.name);

  /** Qayta urinishlar orasidagi kutish (test uchun o'zgartiriladi). */
  protected retryDelayMs = 1500;

  constructor(private readonly config: ConfigService) {}

  /** Kalit bor va `AI_SPEAKING_TTS=off` emas. */
  get enabled(): boolean {
    return Boolean(this.config.get<string>('GEMINI_API_KEY')) && (this.config.get<string>('AI_SPEAKING_TTS') ?? 'on').toLowerCase() !== 'off';
  }

  get voiceName(): string {
    return this.config.get<string>('GEMINI_TTS_VOICE') || 'Kore';
  }

  /** `speaking_prompt_audio.voice_id` uchun yorliq. */
  get voiceLabel(): string {
    return `gemini:${this.voiceName}`;
  }

  /** Matnni WAV ga o'giradi. */
  async speak(text: string): Promise<Buffer> {
    const key = this.config.get<string>('GEMINI_API_KEY');
    if (!key) throw new Error('GEMINI_API_KEY yöq');
    const clean = text.trim().slice(0, MAX_TTS_CHARS);
    if (!clean) throw new Error('ovozga ögiriladigan matn böş');
    const model = this.config.get<string>('AI_MODEL_GEMINI_TTS') || 'gemini-2.5-flash-preview-tts';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    // Savol matni "o'qiladigan matn" sifatida beriladi; ohang ko'rsatmasi imtihonchiga mos.
    const body = JSON.stringify({
      contents: [{ parts: [{ text: `Say clearly and calmly, like an exam examiner: ${clean}` }] }],
      generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: this.voiceName } } } },
    });
    for (let attempt = 1; ; attempt += 1) {
      const last = attempt >= MAX_ATTEMPTS;
      try {
        const response = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body,
          signal: AbortSignal.timeout(90_000),
        });
        if (response.ok) {
          const payload = (await response.json()) as { candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string; mimeType?: string }; inline_data?: { data?: string; mime_type?: string } }> } }> };
          const part = payload.candidates?.[0]?.content?.parts?.find((item) => item.inlineData?.data || item.inline_data?.data);
          const inline = part?.inlineData ?? part?.inline_data;
          if (!inline?.data) throw new Error('javobda audio yöq');
          const mime = (part?.inlineData?.mimeType ?? part?.inline_data?.mime_type) ?? '';
          const rate = Number(/rate=(\d+)/.exec(mime)?.[1]) || DEFAULT_RATE;
          return pcmToWav(Buffer.from(inline.data, 'base64'), rate);
        }
        if (last || !(response.status === 429 || response.status >= 500)) throw new Error(`status ${response.status}`);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : '';
        if (last || message.startsWith('status ') || message.startsWith('javobda')) {
          this.logger.warn(`Gemini ovozi ishlamadi: ${message || 'noma\'lum'}`);
          throw cause;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, this.retryDelayMs));
    }
  }
}
