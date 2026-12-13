import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';

type Grades = { lesson: number | null; homework: number | null; conduct: number | null };
type Entry = {
  student_id: number;
  lesson_grade?: number | null;
  homework_grade?: number | null;
  conduct_grade?: number | null;
  attendance: string;
};
export type LessonSnapshot = { homework: string; grades: Map<number, Grades> };

const REMIND_EVERY_MS = 5 * 60 * 1000;
const ATTENDANCE_CHECK_MS = 60 * 1000;
/** Davomat muddati o'tgandan keyin yana shuncha daqiqa «menejer oladi» xabari yuborilishi mumkin (server qayta ishga tushganda eskilariga yog'ilmasin). */
const ATTENDANCE_LOCK_NOTICE_MIN = 30;
const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const clip = (value: string, length: number) => (value.length > length ? `${value.slice(0, length - 1)}…` : value);

/** Guruh nomidan fan: «7-A sinf · Matematika · demo» → «Matematika». */
export function subjectOfGroup(name: string): string {
  const part = name.split('·').map((item) => item.trim()).find((item) => item && !/sinf|demo/i.test(item));
  return part || name;
}

/**
 * Telegram bot orqali bildirishnomalar: yangi uyga vazifa, baho, dars eslatmasi (o'quvchiga)
 * va topshirilgan vazifa (o'qituvchiga). Hech qachon asosiy amalni buzmaydi: xatolar faqat logga yoziladi.
 */
@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private timer?: NodeJS.Timeout;
  private attendanceTimer?: NodeJS.Timeout;

  constructor(
    private readonly config: ConfigService,
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit() {
    if (!this.token()) return;
    this.timer = setInterval(() => void this.remindLessons().catch((error) => this.warn('Dars eslatmasi', error)), REMIND_EVERY_MS);
    this.timer.unref();
    this.attendanceTimer = setInterval(() => void this.remindAttendance().catch((error) => this.warn('Davomat eslatmasi', error)), ATTENDANCE_CHECK_MS);
    this.attendanceTimer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.attendanceTimer) clearInterval(this.attendanceTimer);
  }

  /** Jurnal saqlanishidan oldingi holat (vazifa matni va baholar). */
  async snapshotLesson(lessonId: number): Promise<LessonSnapshot> {
    const [lesson] = await this.dataSource.query(`SELECT homework FROM lesson_plans WHERE id = $1`, [lessonId]);
    const entries: Array<{ student_id: number; lesson_grade: number | null; homework_grade: number | null; conduct_grade: number | null }> =
      await this.dataSource.query(
        `SELECT student_id, lesson_grade, homework_grade, conduct_grade FROM lesson_journal_entries WHERE lesson_id = $1`,
        [lessonId],
      );
    return {
      homework: String(lesson?.homework ?? '').trim(),
      grades: new Map(entries.map((row) => [Number(row.student_id), { lesson: row.lesson_grade, homework: row.homework_grade, conduct: row.conduct_grade }])),
    };
  }

  /** Jurnal saqlangach: yangi vazifa va yangi/o'zgargan baholar haqida xabar. */
  async journalSaved(lessonId: number, groupId: number, before: LessonSnapshot, homework: string, entries: Entry[]): Promise<void> {
    try {
      const [lesson] = await this.dataSource.query(
        `SELECT l.topic, g.name AS "groupName" FROM lesson_plans l JOIN school_groups g ON g.id = l.group_id WHERE l.id = $1`,
        [lessonId],
      );
      if (!lesson) return;
      const subject = escapeHtml(subjectOfGroup(lesson.groupName));
      const text = homework.trim();

      if (text && text !== before.homework) {
        const roster: Array<{ id: number }> = await this.dataSource.query(
          `SELECT id FROM school_students WHERE group_id = $1 AND is_active = true`,
          [groupId],
        );
        await this.notifyStudents(
          roster.map((row) => Number(row.id)),
          `📚 <b>Yangi uyga vazifa</b> · ${subject}\n<b>${escapeHtml(lesson.topic)}</b>\n${escapeHtml(clip(text, 300))}`,
        );
      }

      for (const entry of entries) {
        if (entry.attendance === 'absent') continue;
        const now: Grades = { lesson: entry.lesson_grade ?? null, homework: entry.homework_grade ?? null, conduct: entry.conduct_grade ?? null };
        const old = before.grades.get(entry.student_id);
        const parts: string[] = [];
        if (now.lesson !== null && now.lesson !== old?.lesson) parts.push(`Dars ${now.lesson}`);
        if (now.homework !== null && now.homework !== old?.homework) parts.push(`Vazifa ${now.homework}`);
        if (now.conduct !== null && now.conduct !== old?.conduct) parts.push(`Xulq ${now.conduct}`);
        if (!parts.length) continue;
        await this.notifyStudents([entry.student_id], `⭐ <b>Yangi baho</b> · ${subject}\n${parts.join(' · ')}\n<i>${escapeHtml(lesson.topic)}</i>`);
      }
    } catch (error) {
      this.warn('Jurnal bildirishnomasi', error);
    }
  }

  /** O'quvchi vazifa topshirganda guruh o'qituvchisiga xabar. */
  async homeworkSubmitted(studentId: number, lessonId: number): Promise<void> {
    try {
      const [row] = await this.dataSource.query(
        `SELECT s.full_name AS student, l.topic, t.telegram_user_id AS chat
         FROM school_students s
         JOIN lesson_plans l ON l.id = $2
         JOIN school_groups g ON g.id = l.group_id
         JOIN teachers t ON t.id = g.teacher_id
         WHERE s.id = $1 AND t.telegram_user_id IS NOT NULL`,
        [studentId, lessonId],
      );
      if (!row) return;
      await this.send(String(row.chat), `📥 <b>${escapeHtml(row.student)}</b> uyga vazifa topshirdi\n<i>${escapeHtml(row.topic)}</i>`, 'teacher');
    } catch (error) {
      this.warn('Topshirilgan vazifa bildirishnomasi', error);
    }
  }

  /** Bugungi darslardan ~1 soat oldin o'quvchi va o'qituvchiga eslatma. Har dars uchun faqat bir marta. */
  async remindLessons(): Promise<void> {
    const rows: Array<{ groupId: number; groupName: string; day: string; start: string; topic: string | null; teacherChat: string | null }> =
      await this.dataSource.query(`
        WITH t AS (SELECT now() AT TIME ZONE 'Asia/Tashkent' AS ts)
        SELECT g.id AS "groupId", g.name AS "groupName", t.ts::date::text AS day,
               to_char((slot->>'start_time')::time, 'HH24:MI') AS start, l.topic,
               tc.telegram_user_id::text AS "teacherChat"
        FROM school_groups g
        CROSS JOIN t
        CROSS JOIN LATERAL jsonb_array_elements(g.schedule) AS slot
        LEFT JOIN lesson_plans l ON l.group_id = g.id AND l.lesson_date = t.ts::date
        LEFT JOIN teachers tc ON tc.id = g.teacher_id
        WHERE (slot->>'day_of_week')::int = extract(isodow FROM t.ts)::int
          AND (slot->>'start_time')::time BETWEEN t.ts::time + interval '45 minutes' AND t.ts::time + interval '65 minutes'
      `);
    for (const row of rows) {
      const key = `lesson:${row.groupId}:${row.day}:${row.start}`;
      const claimed = await this.dataSource.query(`INSERT INTO push_log ("key") VALUES ($1) ON CONFLICT DO NOTHING RETURNING "key"`, [key]);
      if (!claimed.length) continue;
      const subject = escapeHtml(subjectOfGroup(row.groupName));
      const topic = row.topic ? `\n<i>${escapeHtml(row.topic)}</i>` : '';
      const roster: Array<{ id: number }> = await this.dataSource.query(
        `SELECT id FROM school_students WHERE group_id = $1 AND is_active = true`,
        [row.groupId],
      );
      await this.notifyStudents(roster.map((item) => Number(item.id)), `⏰ <b>${subject}</b> darsi soat <b>${row.start}</b> da boshlanadi${topic}`);
      if (row.teacherChat) await this.send(row.teacherChat, `⏰ <b>${subject}</b> darsi soat <b>${row.start}</b> da boshlanadi${topic}`, 'teacher');
    }
    await this.dataSource.query(`DELETE FROM push_log WHERE created_at < now() - interval '3 days'`);
  }

  /**
   * Davomat: dars boshlanganda o'qituvchiga «N daqiqa ichida davomat oling», muddat o'tsa «davomatni menejer oladi».
   * Har dars uchun har xabar faqat bir marta. Davomat allaqachon olingan bo'lsa xabar yuborilmaydi.
   */
  async remindAttendance(): Promise<void> {
    const rows: Array<{ groupId: number; groupName: string; day: string; start: string; chat: string; grace: number; expired: boolean }> =
      await this.dataSource.query(
        `WITH t AS (SELECT now() AT TIME ZONE 'Asia/Tashkent' AS ts), cfg AS (SELECT grace_minutes AS grace FROM attendance_settings WHERE id = 1)
         SELECT g.id AS "groupId", g.name AS "groupName", t.ts::date::text AS day, to_char((slot->>'start_time')::time, 'HH24:MI') AS start,
                tc.telegram_user_id::text AS chat, cfg.grace AS grace,
                (t.ts::time >= (slot->>'start_time')::time + make_interval(mins => cfg.grace)) AS expired
         FROM school_groups g
         CROSS JOIN t CROSS JOIN cfg
         CROSS JOIN LATERAL jsonb_array_elements(g.schedule) AS slot
         JOIN teachers tc ON tc.id = g.teacher_id
         WHERE tc.telegram_user_id IS NOT NULL AND g.admin_group_id IS NOT NULL
           AND (slot->>'day_of_week')::int = extract(isodow FROM t.ts)::int
           AND t.ts::time >= (slot->>'start_time')::time
           AND t.ts::time <= (slot->>'start_time')::time + make_interval(mins => cfg.grace + $1)
           AND EXISTS (SELECT 1 FROM school_students s WHERE s.group_id = g.id AND s.is_active = true)
           AND NOT EXISTS (SELECT 1 FROM lesson_plans l WHERE l.group_id = g.id AND l.lesson_date = t.ts::date AND l.attendance_at IS NOT NULL)`,
        [ATTENDANCE_LOCK_NOTICE_MIN],
      );
    for (const row of rows) {
      const key = `${row.expired ? 'attn-lock-t' : 'attn-start-t'}:${row.groupId}:${row.day}:${row.start}`;
      const claimed = await this.dataSource.query(`INSERT INTO push_log ("key") VALUES ($1) ON CONFLICT DO NOTHING RETURNING "key"`, [key]);
      if (!claimed.length) continue;
      const subject = escapeHtml(subjectOfGroup(row.groupName));
      await this.send(
        row.chat,
        row.expired
          ? `⛔ <b>${subject}</b> darsi (${row.start}) davomati vaqti o‘tdi. Davomatni endi menejer oladi, shundan keyin baholarni to‘ldirishingiz mumkin.`
          : `📋 <b>${subject}</b> darsi boshlandi (${row.start}). Davomatni <b>${row.grace} daqiqa ichida</b> oling, aks holda uni menejer oladi.`,
        'teacher',
      );
    }
  }

  /** Telegram bilan bog'langan va bildirishnomani o'chirmagan o'quvchilarga yuboradi. */
  async notifyStudents(studentIds: number[], html: string): Promise<void> {
    if (!studentIds.length || !this.token()) return;
    const rows: Array<{ chat: string }> = await this.dataSource.query(
      `SELECT DISTINCT telegram_user_id::text AS chat FROM school_students
       WHERE id = ANY($1::int[]) AND is_active = true AND notify_enabled = true AND telegram_user_id IS NOT NULL`,
      [studentIds],
    );
    for (const row of rows) await this.send(row.chat, html, 'student');
  }

  private token() {
    return this.config.get<string>('TELEGRAM_BOT_TOKEN');
  }

  private appUrl(kind: 'student' | 'teacher'): string | undefined {
    const base = this.config.get<string>('TELEGRAM_WEBAPP_URL');
    if (!base) return undefined;
    return base.replace(/\/telegram\/(teacher|student)\/?$/, '/telegram') .replace(/\/telegram\/?$/, `/telegram/${kind}`);
  }

  private async send(chatId: string, html: string, kind: 'student' | 'teacher'): Promise<void> {
    const token = this.token();
    if (!token) return;
    const url = this.appUrl(kind);
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: html,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          ...(url ? { reply_markup: { inline_keyboard: [[{ text: 'Ochish', web_app: { url } }]] } } : {}),
        }),
      });
      if (!response.ok) this.logger.warn(`Telegram xabar yuborilmadi (${response.status}).`);
    } catch (error) {
      this.warn('Telegram so‘rovi', error);
    }
  }

  private warn(label: string, error: unknown) {
    this.logger.warn(`${label}: ${error instanceof Error ? error.message : 'noma’lum xato'}`);
  }
}
