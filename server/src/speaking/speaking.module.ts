import { Module } from '@nestjs/common';
import { ElevenLabsService } from './elevenlabs.service.js';
import { GeminiAudioService } from './gemini-audio.service.js';
import { GeminiSpeechService } from './gemini-speech.service.js';

@Module({
  providers: [ElevenLabsService, GeminiAudioService, GeminiSpeechService],
  exports: [ElevenLabsService, GeminiAudioService, GeminiSpeechService],
})
export class SpeakingModule {}
