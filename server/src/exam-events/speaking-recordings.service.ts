import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { ElevenLabsService } from '../speaking/elevenlabs.service.js';
import { GeminiAudioService } from '../speaking/gemini-audio.service.js';
import { sniffRecording } from '../speaking/recording-format.js';
import { isOralSection, openQuestions, type PaperSnapshot } from './exam-event-logic.js';

/** O'quvchi ovozi ochiq `/uploads` ga tushmaydi: alohida yopiq papka, faqat imtihonchi API orqali tinglaydi. */
export const RECORDINGS_DIR = resolve(process.env.RECORDINGS_DIR ?? join(process.cwd(), 'recordings'));
export const RECORDING_MAX_BYTES = 20 * 1024 * 1024;
const MAX_DURATION_SEC = 900;

@Injectable()
export class SpeakingRecordingsService {
  constructor(private readonly dataSource: DataSource, private readonly voice: ElevenLabsService, private readonly gemini: GeminiAudioService) {}

  /**
   * Hali matnga o'girilmagan yozuvlarni qayta ishlaydi. Gemini sozlangan bo'lsa audio to'g'ridan-to'g'ri eshitiladi:
   * bir chaqiruvda matn + AI ball + izoh olinadi. Gemini ishlamasa (yoki sozlanmagan bo'lsa) ElevenLabs (STT) bilan inglizcha matnga
   * o'giriladi, ball esa keyin matn orqali hisoblanadi. Bitta yozuv xatosi boshqalarini to'xtatmaydi; xato bo'lgan yozuv `failed`
   * bo'ladi va keyingi urinishda qayta o'riladi.
   */
  async transcribePending(sittingId: number): Promise<{ done: number; failed: number }> {
    if (!this.voice.enabled && !this.gemini.enabled) return { done: 0, failed: 0 };
    const rows: { questionId: number; fileName: string; mime: string; snapshot: PaperSnapshot }[] = await this.dataSource.query(
      `SELECT r.question_id AS "questionId", r.file_name AS "fileName", r.mime, e.paper_snapshot AS snapshot
       FROM exam_speaking_recordings r JOIN exam_sittings s ON s.id = r.sitting_id JOIN exam_events e ON e.id = s.event_id
       WHERE r.sitting_id = $1 AND r.transcript_status <> 'done' ORDER BY r.question_id`, [sittingId]);
    let done = 0;
    let failed = 0;
    for (const row of rows) {
      try {
        const audio = await readFile(join(RECORDINGS_DIR, basename(row.fileName)));
        const task = openQuestions(row.snapshot).find((item) => item.question.id === row.questionId)?.question;
        const heard = this.gemini.enabled && task ? await this.gemini.analyze(audio, row.mime, { prompt: task.prompt, points: task.points }).catch(() => null) : null;
        if (heard) {
          await this.dataSource.query(
            `UPDATE exam_speaking_recordings SET transcript = $3, transcript_status = 'done', ai_score = $4, ai_comment = $5 WHERE sitting_id = $1 AND question_id = $2`,
            [sittingId, row.questionId, heard.transcript, heard.score, heard.comment]);
        } else {
          const text = await this.voice.transcribe(audio, row.mime);
          await this.dataSource.query(
            `UPDATE exam_speaking_recordings SET transcript = $3, transcript_status = 'done', ai_score = NULL, ai_comment = NULL WHERE sitting_id = $1 AND question_id = $2`, [sittingId, row.questionId, text]);
        }
        done += 1;
      } catch {
        await this.dataSource.query(
          `UPDATE exam_speaking_recordings SET transcript_status = 'failed' WHERE sitting_id = $1 AND question_id = $2`, [sittingId, row.questionId]).catch(() => undefined);
        failed += 1;
      }
    }
    return { done, failed };
  }

  /** Audio orqali bir chaqiruvda olingan AI ballari (savol id bo'yicha). Matn orqali baholanadiganlar bu yerda yo'q. */
  async audioScores(sittingId: number): Promise<Map<number, { score: number; comment: string }>> {
    const rows: { questionId: number; score: number; comment: string | null }[] = await this.dataSource.query(
      `SELECT question_id AS "questionId", ai_score AS score, ai_comment AS comment FROM exam_speaking_recordings
       WHERE sitting_id = $1 AND transcript_status = 'done' AND ai_score IS NOT NULL`, [sittingId]);
    return new Map(rows.map((row) => [row.questionId, { score: row.score, comment: row.comment ?? '' }]));
  }

  /** Bitta Speaking savoliga javob yozuvini saqlaydi; shu savolga oldingi yozuv bo'lsa almashtiradi. */
  async save(sittingId: number, questionId: number, file: Express.Multer.File | undefined, durationSec?: unknown) {
    if (!file) throw new BadRequestException('Audio yozuv yuborilmadi.');
    if (file.size > RECORDING_MAX_BYTES) throw new BadRequestException(`Yozuv hajmi ${RECORDING_MAX_BYTES / 1024 / 1024} MB dan oşmasligi kerak.`);
    const format = sniffRecording(file.buffer);
    if (!format) throw new BadRequestException('Audio formati qöllab-quvvatlanmaydi.');

    const [sitting] = await this.dataSource.query(
      `SELECT s.status, e.paper_snapshot AS snapshot FROM exam_sittings s JOIN exam_events e ON e.id = s.event_id WHERE s.id = $1`, [sittingId]);
    if (!sitting) throw new NotFoundException('Topşiriş yozuvi topilmadi.');
    if (sitting.status !== 'in_progress') throw new ConflictException('Imtihon boşlanmagan yoki tugagan.');
    const snapshot = sitting.snapshot as PaperSnapshot;
    const isSpeakingQuestion = snapshot.sections.some((section) => isOralSection(section) && section.questions.some((q) => q.id === questionId && q.kind === 'open'));
    if (!isSpeakingQuestion) throw new BadRequestException('Bu savol oğzaki (Speaking) savol emas.');

    const seconds = Math.round(Number(durationSec));
    const duration = Number.isFinite(seconds) ? Math.max(0, Math.min(MAX_DURATION_SEC, seconds)) : null;
    await mkdir(RECORDINGS_DIR, { recursive: true });
    const fileName = `${sittingId}-${questionId}-${randomBytes(8).toString('hex')}.${format.ext}`;
    await writeFile(join(RECORDINGS_DIR, fileName), file.buffer);

    const [previous] = await this.dataSource.query(`SELECT file_name AS "fileName" FROM exam_speaking_recordings WHERE sitting_id = $1 AND question_id = $2`, [sittingId, questionId]);
    await this.dataSource.query(
      `INSERT INTO exam_speaking_recordings (sitting_id, question_id, file_name, mime, bytes, duration_sec)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (sitting_id, question_id) DO UPDATE SET file_name = EXCLUDED.file_name, mime = EXCLUDED.mime, bytes = EXCLUDED.bytes,
         duration_sec = EXCLUDED.duration_sec, transcript = NULL, transcript_status = 'pending', created_at = now()`,
      [sittingId, questionId, fileName, format.mime, file.size, duration]);
    if (previous?.fileName && previous.fileName !== fileName) await unlink(join(RECORDINGS_DIR, previous.fileName)).catch(() => undefined);
    return { saved: true, questionId };
  }

  /** Imtihonchi tinglashi uchun: fayl yo'li va turi. */
  async locate(sittingId: number, questionId: number) {
    const [row] = await this.dataSource.query(
      `SELECT file_name AS "fileName", mime FROM exam_speaking_recordings WHERE sitting_id = $1 AND question_id = $2`, [sittingId, questionId]);
    if (!row || row.fileName !== row.fileName.replace(/[^\w.-]/g, '')) throw new NotFoundException('Yozuv topilmadi.');
    return { path: join(RECORDINGS_DIR, row.fileName as string), mime: row.mime as string };
  }
}
