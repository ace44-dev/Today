import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { MEMBER_EXPECTED, MEMBER_FEE } from '../finance/owed.js';
import { DataSource } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { ConfigService } from '@nestjs/config';
import { UploadsService } from '../uploads/uploads.service.js';
import { PushService } from '../push/push.service.js';
import { verifyInitData } from '../telegram/init-data.js';
import { isPhoneQr, phoneDay, recordStudentHandin } from '../attendance/phone-box.js';

const COIN_HOMEWORK_SUBMIT = 5;
const COIN_ATTENDANCE = 1;
const COIN_GRADE = 10;
const COIN_HOMEWORK_GRADE = 5;

@Injectable()
export class StudentService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly jwt: JwtService,
    private readonly uploads: UploadsService,
    private readonly config: ConfigService,
    private readonly push: PushService,
  ) {}

  async login(accessCode: string, password: string, initData?: string) {
    const code = accessCode.trim().toUpperCase();
    const rows = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", s.grade, s.access_code AS "accessCode", s.password_hash AS "passwordHash"
       FROM school_students s WHERE s.is_active = true AND upper(s.access_code) = $1`,
      [code],
    );
    const student = rows[0];
    if (!student?.passwordHash) {
      throw new UnauthorizedException('Kod yoki parol notöğri.');
    }
    const ok = await bcrypt.compare(password, student.passwordHash);
    if (!ok) throw new UnauthorizedException('Kod yoki parol notöğri.');

    await this.linkTelegram(student.id, initData);

    const token = await this.jwt.signAsync({
      sub: student.id,
      email: student.accessCode,
      role: 'student',
    });
    return {
      accessToken: token,
      tokenType: 'Bearer',
      user: { id: student.id, fullName: student.fullName, grade: student.grade, role: 'student' },
    };
  }

  /**
   * Mini-app ichidan kirilsa, imzosi tekshirilgan Telegram ID o'quvchiga bog'lanadi (bildirishnomalar uchun).
   * Bitta Telegram hisob bitta o'quvchiga bog'lanadi: telefon boshqa o'quvchiga o'tsa, eskisining xabarlari to'xtaydi.
   * Xato bo'lsa kirishni to'xtatmaydi.
   */
  private async linkTelegram(studentId: number, initData?: string) {
    const botToken = this.config.get<string>('TELEGRAM_BOT_TOKEN');
    if (!initData || !botToken) return;
    try {
      const telegramId = verifyInitData(initData, botToken);
      await this.dataSource.query(`UPDATE school_students SET telegram_user_id = NULL WHERE telegram_user_id = $1 AND id <> $2`, [telegramId, studentId]);
      await this.dataSource.query(`UPDATE school_students SET telegram_user_id = $1 WHERE id = $2`, [telegramId, studentId]);
    } catch { /* imzo noto'g'ri yoki bot sozlanmagan — faqat bildirishnoma bo'lmaydi */ }
  }

  /** Hisobdan chiqqanda: bu qurilmaga boshqa xabar kelmasin. */
  async unlinkTelegram(studentId: number) {
    await this.dataSource.query(`UPDATE school_students SET telegram_user_id = NULL WHERE id = $1`, [studentId]);
    return { unlinked: true };
  }

  /** Telefon qutisi: bugun telefon topshirilganmi (ilovadagi QR tugmasi uchun). */
  async phoneToday(studentId: number) {
    const [row] = await this.dataSource.query(
      `SELECT handed_at AS "handedAt" FROM phone_handins WHERE student_id = $1 AND day = $2 AND handed_at IS NOT NULL`,
      [studentId, phoneDay()],
    );
    return { handedAt: (row?.handedAt as Date | undefined) ?? null };
  }

  /** O'quvchi ilovada quti yonidagi QR kodni skanerladi. */
  async phoneHandin(studentId: number, code: string) {
    if (!isPhoneQr(code)) throw new BadRequestException('Bu telefon qutisining QR kodi emas. Quti yonidagi QR kodni skanerlang.');
    return { handedAt: await recordStudentHandin(this.dataSource, studentId, phoneDay()) };
  }

  async setNotifications(studentId: number, enabled: boolean) {
    await this.dataSource.query(`UPDATE school_students SET notify_enabled = $2 WHERE id = $1`, [studentId, enabled]);
    return { notifyEnabled: enabled };
  }

  /** coin_transactions asosida balans */
  private async coinBalance(studentId: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT coalesce(sum(amount), 0)::int AS balance FROM coin_transactions WHERE student_id = $1`,
      [studentId],
    );
    return rows[0].balance;
  }

  /** Ketma-ket dars kunlari: oxirgi dars bugun yoki kecha bo'lsa, orqaga sanaydi */
  private async streak(studentId: number): Promise<number> {
    const rows = await this.dataSource.query(
      `SELECT DISTINCT l.lesson_date::text AS d
       FROM lesson_journal_entries e JOIN lesson_plans l ON l.id = e.lesson_id
       WHERE e.student_id = $1 AND e.attendance IN ('present', 'late')
       ORDER BY d DESC LIMIT 60`,
      [studentId],
    );
    if (!rows.length) return 0;
    const days = new Set(rows.map((r: { d: string }) => r.d));
    const cursor = new Date();
    const fmt = (dt: Date) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    // Bugun dars bo'lmasa, streak kechadan boshlanadi
    if (!days.has(fmt(cursor))) cursor.setDate(cursor.getDate() - 1);
    let streak = 0;
    while (days.has(fmt(cursor))) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
    return streak;
  }

  private async profile(studentId: number) {
    const rows = await this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", s.grade, s.admission_level AS "admissionLevel",
              g.id AS "groupId", g.name AS "groupName", g.schedule,
              sc.name AS "schoolName", f.name AS "filialName",
              tu.full_name AS "teacherName", tu.phone AS "teacherPhone",
              s.notify_enabled AS "notifyEnabled", (s.telegram_user_id IS NOT NULL) AS "telegramLinked"
       FROM school_students s
       JOIN school_groups g ON g.id = s.group_id
       LEFT JOIN teachers t ON t.id = g.teacher_id
       LEFT JOIN users tu ON tu.id = t.user_id
       JOIN filials f ON f.id = g.filial_id
       JOIN schools sc ON sc.id = f.school_id
       WHERE s.id = $1 AND s.is_active = true`,
      [studentId],
    );
    if (!rows[0]) throw new NotFoundException('Öquvçi topilmadi.');
    return rows[0];
  }

  async me(studentId: number) {
    const profile = await this.profile(studentId);
    const [coins, streak, avg, leaderboard, attendance, ranking] = await Promise.all([
      this.coinBalance(studentId),
      this.streak(studentId),
      this.dataSource.query(
        `SELECT round(avg(e.lesson_grade)::numeric, 1) AS avg
         FROM lesson_journal_entries e
         WHERE e.student_id = $1 AND e.lesson_grade IS NOT NULL AND e.attendance <> 'absent'`,
        [studentId],
      ),
      this.leaderboard(profile.groupId),
      this.dataSource.query(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE attendance = 'present')::int AS present,
                count(*) FILTER (WHERE attendance = 'late')::int AS late,
                count(*) FILTER (WHERE attendance = 'absent')::int AS absent
         FROM lesson_journal_entries WHERE student_id = $1`,
        [studentId],
      ),
      this.dataSource.query(
        `SELECT s.id, row_number() OVER (ORDER BY avg(e.lesson_grade) FILTER (WHERE e.attendance <> 'absent') DESC NULLS LAST)::int AS place,
                count(*) OVER ()::int AS size
         FROM school_students s
         JOIN lesson_journal_entries e ON e.student_id = s.id AND e.lesson_grade IS NOT NULL
         WHERE s.group_id = $1 AND s.is_active = true
         GROUP BY s.id`,
        [profile.groupId],
      ),
    ]);
    const mine = ranking.find((row: { id: number }) => row.id === studentId);
    return {
      ...profile, coins, streak, averageGrade: avg[0]?.avg ?? null, leaderboard,
      attendance: attendance[0] ?? { total: 0, present: 0, late: 0, absent: 0 },
      rank: mine ? { place: mine.place, size: mine.size } : null,
    };
  }

  private leaderboard(groupId: number) {
    return this.dataSource.query(
      `SELECT s.full_name AS "fullName",
              round(avg(e.lesson_grade) FILTER (WHERE e.attendance <> 'absent')::numeric, 1) AS "averageGrade",
              count(*) FILTER (WHERE e.attendance IN ('present','late'))::int AS "attended"
       FROM school_students s
       JOIN lesson_journal_entries e ON e.student_id = s.id
       WHERE s.group_id = $1 AND s.is_active = true AND e.lesson_grade IS NOT NULL
       GROUP BY s.id, s.full_name
       ORDER BY "averageGrade" DESC NULLS LAST LIMIT 50`,
      [groupId],
    );
  }

  /** O'quvchining to'lovlari va imtihon natijalari (qabul yozuvi orqali bog'langan). */
  async account(studentId: number) {
    const [link] = await this.dataSource.query(
      `SELECT i.id, i.test_results AS "testResults", i.cefr_outcome AS "cefrOutcome"
       FROM school_students s JOIN student_intakes i ON i.id = s.intake_id
       WHERE s.id = $1 AND s.is_active = true`,
      [studentId],
    );
    if (!link) return { linked: false, payments: [], finance: null, exams: [], cefr: null };
    const payments = await this.dataSource.query(
      `SELECT p.id, p.amount::float8 AS amount, p.method, p.paid_at::text AS "paidAt", g.name AS "groupName"
       FROM payments p LEFT JOIN groups g ON g.id = p.group_id
       WHERE p.student_id = $1 ORDER BY p.paid_at DESC, p.id DESC LIMIT 100`,
      [link.id],
    );
    const [owed] = await this.dataSource.query(
      `SELECT COALESCE(SUM(${MEMBER_EXPECTED}), 0)::float8 AS expected,
              COALESCE(SUM(${MEMBER_FEE}), 0)::float8 AS monthly
       FROM group_members m JOIN groups g ON g.id = m.group_id
       WHERE m.student_id = $1 AND g.is_active AND ${MEMBER_FEE} > 0`,
      [link.id],
    );
    const paid = payments.reduce((sum: number, row: { amount: number }) => sum + row.amount, 0);
    const exams = (link.testResults ?? []).map((r: { subject: string; score: number; total: number; reached_level: number; completed_at: string }) => ({
      subject: r.subject, score: r.score, total: r.total, level: r.reached_level, completedAt: r.completed_at,
    }));
    const cefr = link.cefrOutcome ? { claimed: link.cefrOutcome.claimed, confirmed: link.cefrOutcome.confirmed } : null;
    return {
      linked: true,
      payments,
      finance: { monthly: owed.monthly, paid, debt: Math.max(owed.expected - paid, 0) },
      exams,
      cefr,
    };
  }

  async dashboard(studentId: number) {
    const profile = await this.profile(studentId);
    const [coins, streak, recent, leaderboard, upcoming] = await Promise.all([
      this.coinBalance(studentId),
      this.streak(studentId),
      this.dataSource.query(
        `SELECT l.lesson_date::text AS "lessonDate", l.topic, g.name AS "groupName", e.lesson_grade AS "lessonGrade",
                e.homework_grade AS "homeworkGrade", e.conduct_grade AS "conductGrade", e.attendance
         FROM lesson_journal_entries e
         JOIN lesson_plans l ON l.id = e.lesson_id
         JOIN school_groups g ON g.id = l.group_id
         WHERE e.student_id = $1 ORDER BY l.lesson_date DESC LIMIT 5`,
        [studentId],
      ),
      this.leaderboard(profile.groupId),
      this.dataSource.query(
        `SELECT l.id, l.lesson_date::text AS "lessonDate", l.topic, l.homework
         FROM lesson_plans l
         WHERE l.group_id = $1 AND l.lesson_date >= CURRENT_DATE - INTERVAL '3 days'
         ORDER BY l.lesson_date LIMIT 5`,
        [profile.groupId],
      ),
    ]);
    return {
      student: { id: profile.id, fullName: profile.fullName, grade: profile.grade, groupName: profile.groupName, schoolName: profile.schoolName },
      coins, streak, recentGrades: recent, leaderboard,
      upcomingLessons: upcoming.map((l: { homework?: string }) => ({ ...l, hasHomework: Boolean(l.homework?.trim()) })),
    };
  }

  async homework(studentId: number) {
    const profile = await this.profile(studentId);
    const rows = await this.dataSource.query(
      `SELECT l.id AS "lessonId", l.lesson_date::text AS "lessonDate", l.topic, l.homework,
              l.material_url AS "materialUrl", l.material_name AS "materialName",
              hs.status AS "submissionStatus", hs.answer AS "submissionAnswer", hs.file_url AS "submissionFileUrl",
              hs.review_note AS "reviewNote", g.name AS "groupName"
       FROM lesson_plans l
       JOIN school_groups g ON g.id = l.group_id
       LEFT JOIN homework_submissions hs ON hs.lesson_id = l.id AND hs.student_id = $1
       WHERE l.group_id = $2 AND (l.homework <> '' OR l.material_url IS NOT NULL) AND l.lesson_date <= CURRENT_DATE + INTERVAL '14 days'
       ORDER BY l.lesson_date DESC LIMIT 30`,
      [studentId, profile.groupId],
    );
    return { homework: rows };
  }

  async submitHomework(studentId: number, lessonId: number, answer: string, fileUrl?: string) {
    const text = answer.trim();
    if (!text && !fileUrl) throw new BadRequestException('Javob matnini kiriting yoki fayl biriktiring.');
    const owns = await this.dataSource.query(
      `SELECT l.id FROM lesson_plans l
       JOIN school_groups g ON g.id = l.group_id
       JOIN school_students s ON s.group_id = g.id
       WHERE l.id = $1 AND s.id = $2`,
      [lessonId, studentId],
    );
    if (!owns.length) throw new NotFoundException('Vazifa topilmadi.');

    const [previous] = await this.dataSource.query(
      `SELECT file_url FROM homework_submissions WHERE student_id = $1 AND lesson_id = $2`,
      [studentId, lessonId],
    );
    const [submission] = await this.dataSource.query(
      `INSERT INTO homework_submissions (student_id, lesson_id, answer, file_url)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (student_id, lesson_id) DO UPDATE SET answer = EXCLUDED.answer, file_url = EXCLUDED.file_url, status = 'pending', review_note = '', reviewed_at = NULL
       RETURNING id, status`,
      [studentId, lessonId, text.slice(0, 4000), fileUrl || null],
    );
    if (previous && previous.file_url !== (fileUrl || null)) await this.uploads.remove(previous.file_url);

    // Coin berish — faqat birinchi topshirishda
    await this.dataSource.query(
      `INSERT INTO coin_transactions (student_id, amount, reason, source_key)
       VALUES ($1, $2, 'vazifa', $3) ON CONFLICT DO NOTHING`,
      [studentId, COIN_HOMEWORK_SUBMIT, `hwsubmit:${studentId}:${lessonId}`],
    );
    void this.push.homeworkSubmitted(studentId, lessonId);
    return { saved: true, status: submission.status, coinsAwarded: COIN_HOMEWORK_SUBMIT };
  }

  async shop(studentId: number) {
    const [items, purchases, coins] = await Promise.all([
      this.dataSource.query(
        `SELECT id, title, description, cost_coins AS "costCoins", image_url AS "imageUrl", category, stock
         FROM shop_items WHERE is_active = true ORDER BY sort_order, id`,
      ),
      this.dataSource.query(
        `SELECT p.id, p.cost_coins AS "costCoins", p.created_at AS "createdAt",
                i.title, i.description, i.image_url AS "imageUrl"
         FROM purchases p JOIN shop_items i ON i.id = p.item_id
         WHERE p.student_id = $1 ORDER BY p.created_at DESC LIMIT 20`,
        [studentId],
      ),
      this.coinBalance(studentId),
    ]);
    return { coins, items, purchases };
  }

  async buy(studentId: number, itemId: number) {
    return this.dataSource.transaction(async (manager) => {
      // Ombordagi sonni poyga holatidan saqlash uchun qatorni qulflaymiz.
      const item = (await manager.query(
        `SELECT id, title, cost_coins AS "costCoins", stock FROM shop_items WHERE id = $1 AND is_active = true FOR UPDATE`,
        [itemId],
      ))[0];
      if (!item) throw new NotFoundException('Tovar topilmadi.');
      if (item.stock !== null && item.stock <= 0) throw new BadRequestException('Bu sovğa tugagan.');
      const balance = (await manager.query(
        `SELECT coalesce(sum(amount), 0)::int AS balance FROM coin_transactions WHERE student_id = $1`,
        [studentId],
      ))[0].balance;
      if (balance < item.costCoins) {
        throw new BadRequestException('Coin yetarli emas.');
      }
      if (item.stock !== null) await manager.query(`UPDATE shop_items SET stock = stock - 1 WHERE id = $1`, [item.id]);
      const [purchase] = await manager.query(
        `INSERT INTO purchases (student_id, item_id, cost_coins, filial_id)
         VALUES ($1, $2, $3, (SELECT filial_id FROM school_students WHERE id = $1)) RETURNING id`,
        [studentId, item.id, item.costCoins],
      );
      await manager.query(
        `INSERT INTO coin_transactions (student_id, amount, reason, source_key)
         VALUES ($1, $2, 'xarid', $3)`,
        [studentId, -item.costCoins, `purchase:${purchase.id}`],
      );
      return { bought: true, title: item.title, coinsLeft: balance - item.costCoins };
    });
  }

  /** O'qituvchi jurnali saqlanganda coin yozish — school.service ichidan chaqiriladi */
  async awardJournalCoins(manager: import('typeorm').EntityManager, lessonId: number, entries: Array<{
    student_id: number; lesson_grade?: number | null; homework_grade?: number | null; attendance: string;
  }>) {
    for (const entry of entries) {
      const base = { studentId: entry.student_id, lessonId };
      const inserts: Array<[number, string, string]> = [];
      if (entry.attendance !== 'absent') {
        inserts.push([COIN_ATTENDANCE, 'davomat', `attend:${lessonId}:${entry.student_id}`]);
        if (entry.lesson_grade != null && entry.lesson_grade >= 4) {
          inserts.push([COIN_GRADE, 'baholash', `grade:${lessonId}:${entry.student_id}`]);
        }
        if (entry.homework_grade != null && entry.homework_grade >= 4) {
          inserts.push([COIN_HOMEWORK_GRADE, 'vazifa-baho', `hwgrade:${lessonId}:${entry.student_id}`]);
        }
      }
      for (const [amount, reason, sourceKey] of inserts) {
        await manager.query(
          `INSERT INTO coin_transactions (student_id, amount, reason, source_key)
           VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
          [base.studentId, amount, reason, sourceKey],
        );
      }
    }
  }
}
