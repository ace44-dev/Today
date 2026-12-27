/**
 * Ishlayotgan serverga qarshi API testi (rol huquqlari + kitob buyurtmasi oqimi).
 *
 *   npm run dev:server            # bir terminalda
 *   npm run test:e2e              # boshqasida (E2E=1 avtomatik qo'yiladi)
 *
 * Test vaqtinchalik "e2e-*@test.local" foydalanuvchilari va "E2E " bilan boshlanuvchi
 * yozuvlar yaratadi, oxirida hammasini o'chiradi. Bazani .env dan oladi, shuning
 * uchun productionga qarshi ISHLATMANG. Login cheklovi (8/daqiqa) bor: testni
 * ketma-ket tez-tez ishga tushirmang.
 */
import bcrypt from 'bcryptjs';
import { config } from 'dotenv';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

config({ path: '.env' });

const BASE = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.PORT ?? 4000}/${process.env.API_PREFIX ?? 'api'}`;
const PASSWORD = 'E2ePass12345';
const ROLES = ['superadmin', 'manager', 'examiner', 'publisher', 'author', 'warehouse', 'branch', 'yurist', 'tablet'] as const;
const emailOf = (role: string) => `e2e-${role}@test.local`;

const db = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
});

const tokens: Record<string, string> = {};
/** Test ishlaydigan filial (Urganch): xodimlar shu filialga biriktiriladi, so'rovlar `X-Filial` bilan yuboriladi. */
let filialId = 0;
/** Filialga biriktiriladigan rollar (markaziy rollar — superadmin, publisher, author, warehouse — filialsiz). */
const FILIAL_ROLES = new Set(['manager', 'examiner', 'accountant', 'teacher', 'support_teacher', 'tablet', 'branch', 'yurist']);

async function call(method: string, path: string, role?: string, body?: unknown, headers?: Record<string, string>) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(role ? { authorization: `Bearer ${tokens[role]}`, 'x-filial': String(filialId) } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

const e2eUsers = "SELECT id FROM users WHERE email LIKE 'e2e-%@test.local'";

async function cleanup() {
  await db.query(
    `DELETE FROM book_payments WHERE order_id IN (SELECT id FROM book_orders WHERE branch LIKE 'E2E %')`,
  );
  await db.query(`DELETE FROM book_orders WHERE branch LIKE 'E2E %'`);
  await db.query(`DELETE FROM bf_print_orders WHERE note LIKE 'E2E %'`);
  // Filial kaliti endi haqiqiy filialdan olinadi: test yozuvlari branch_name bilan emas, yaratgan test xodimi bilan topiladi.
  const e2eRequests = `SELECT id FROM bf_requests WHERE branch_name LIKE 'E2E %' OR created_by IN (${e2eUsers})`;
  await db.query(`DELETE FROM bf_shipments WHERE request_id IN (${e2eRequests})`);
  await db.query(`DELETE FROM bf_requests WHERE id IN (${e2eRequests})`);
  await db.query(`DELETE FROM bf_movements WHERE book_id IN (SELECT id FROM books WHERE title LIKE 'E2E %')`);
  await db.query(`DELETE FROM bf_sales WHERE book_id IN (SELECT id FROM books WHERE title LIKE 'E2E %')`);
  await db.query(`DELETE FROM bf_payments WHERE branch_id LIKE 'e2e-%' OR created_by IN (${e2eUsers})`);
  await db.query(`DELETE FROM books WHERE title LIKE 'E2E %'`);
  await db.query(`DELETE FROM payments WHERE student_id IN (SELECT id FROM student_intakes WHERE full_name LIKE 'E2E %')`);
  await db.query(`DELETE FROM student_intakes WHERE full_name LIKE 'E2E %'`);
  await db.query(
    `UPDATE exam_tablets SET device_id = NULL, last_seen = NULL, student_id = NULL, student_name = NULL, subject = NULL, mode = NULL, cefr = NULL, phase = NULL, started_at = NULL`,
  );
  await db.query(`DELETE FROM exam_questions WHERE subject = 'E2E Fan'`);
  await db.query(`DELETE FROM school_groups WHERE name LIKE 'E2E %'`);
  await db.query(`DELETE FROM groups WHERE name LIKE 'E2E %'`);
  await db.query(`DELETE FROM school_groups WHERE name LIKE 'E2E %'`);
  await db.query(`DELETE FROM legal_cases WHERE title LIKE 'E2E %'`);
  await db.query(`DELETE FROM events WHERE title LIKE 'E2E %'`);
  await db.query(`DELETE FROM teacher_results WHERE student_name LIKE 'E2E %'`);
  await db.query(`DELETE FROM salary_payouts WHERE user_id IN (${e2eUsers}) OR paid_by IN (${e2eUsers})`);
  await db.query(`DELETE FROM user_notifications WHERE kind = 'credit' AND (title LIKE '%E2E %' OR body LIKE '%E2E %')`);
  // Murojaat xabarlari haqiqiy superadminlarga ham boradi; test qoldig'ini tozalaymiz.
  await db.query(`DELETE FROM user_notifications WHERE kind = 'ticket' AND title LIKE '%E2E %'`);
  await db.query(`DELETE FROM users WHERE email LIKE 'e2e-%@test.local'`);
}

describe.skipIf(!process.env.E2E)('API (role matrix + order flow + exam flow)', () => {
  let bookId: number;
  let orderId: number;

  beforeAll(async () => {
    await db.connect();
    await cleanup();
    const hash = await bcrypt.hash(PASSWORD, 10);
    filialId = Number((await db.query(`SELECT id FROM filials WHERE is_active ORDER BY (name = 'Urganch') DESC, id LIMIT 1`)).rows[0].id);
    for (const role of ROLES) {
      const user = await db.query(
        'INSERT INTO users (full_name, email, password_hash, role, filial_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [`E2E ${role}`, emailOf(role), hash, role, FILIAL_ROLES.has(role) ? filialId : null],
      );
      // yurist bir nechta filialga biriktiriladi (`user_filials`), qolganlari `users.filial_id` orqali.
      if (role === 'yurist') await db.query('INSERT INTO user_filials (user_id, filial_id) VALUES ($1, $2)', [user.rows[0].id, filialId]);
    }
    for (const role of ROLES) {
      const login = await call('POST', '/auth/login', undefined, { email: emailOf(role), password: PASSWORD });
      expect(login.status, `login ${role}`).toBe(200);
      tokens[role] = login.data.accessToken ?? login.data.token ?? login.data.access_token;
      expect(tokens[role]).toBeTruthy();
    }
  });

  afterAll(async () => {
    await cleanup();
    await db.end();
  });

  it('exposes an unauthenticated health check', async () => {
    expect(await call('GET', '/health')).toEqual({ status: 200, data: { status: 'ok' } });
  });

  it('rejects wrong credentials and unauthenticated requests', async () => {
    expect((await call('POST', '/auth/login', undefined, { email: emailOf('superadmin'), password: 'wrong-password-1' })).status).toBe(401);
    expect((await call('GET', '/books')).status).toBe(401);
    expect((await call('GET', '/finance/summary')).status).toBe(401);
  });

  it('enforces the role matrix', async () => {
    const matrix: [string, string, Record<string, number>][] = [
      ['GET', '/books', { superadmin: 200, manager: 200, publisher: 200, examiner: 403 }],
      ['GET', '/finance/payments', { superadmin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/notifications', { superadmin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/finance/debts', { superadmin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/finance/summary', { superadmin: 200, manager: 403, publisher: 403, examiner: 403 }],
      ['GET', '/publisher/orders', { superadmin: 200, publisher: 200, manager: 403, examiner: 403 }],
      ['GET', '/books', { tablet: 403, warehouse: 200, branch: 200, yurist: 403, author: 403 }],
      ['GET', '/finance/debts', { yurist: 200, warehouse: 403, branch: 403, author: 403 }],
      ['GET', '/finance/payments', { yurist: 403, warehouse: 403 }],
      ['GET', '/notifications', { yurist: 200, branch: 403 }],
      ['GET', '/exam/questions', { author: 200, warehouse: 403, branch: 403, yurist: 403 }],
      ['GET', '/tasks', { tablet: 403, superadmin: 200, manager: 200, examiner: 200, publisher: 200, author: 200, warehouse: 200, branch: 200, yurist: 200 }],
      ['GET', '/my-notifications', { author: 200, warehouse: 200, branch: 200, yurist: 200 }],
    ];
    for (const [method, path, expected] of matrix) {
      for (const [role, status] of Object.entries(expected)) {
        expect((await call(method, path, role)).status, `${role} ${method} ${path}`).toBe(status);
      }
    }
  });

  it('reports debts with consistent totals', async () => {
    const { status, data } = await call('GET', '/finance/debts', 'manager');
    expect(status).toBe(200);
    const sum = data.items.reduce((acc: number, item: { debt: number }) => acc + item.debt, 0);
    expect(data.totals.students).toBe(data.items.length);
    expect(data.totals.debt).toBeCloseTo(sum);
    for (const item of data.items) {
      expect(item.debt).toBeGreaterThan(0);
      expect(item.debt).toBeCloseTo(item.expected - item.paid);
    }
  });

  it('runs a book order through manager → publisher with the right permissions', async () => {
    const book = await call('POST', '/books', 'manager', { title: 'E2E kitob', price: 10000 });
    expect(book.status).toBe(201);
    bookId = book.data.id;

    const order = await call('POST', '/book-orders', 'manager', {
      items: [{ bookId, quantity: 3 }],
      branch: 'E2E filial',
    });
    expect(order.status).toBe(201);
    orderId = order.data.id;
    expect(order.data.status).toBe('new');

    const status = (role: string, next: string) =>
      call('POST', `/book-orders/${orderId}/status`, role, { status: next });

    expect((await status('manager', 'accepted')).status, 'manager cannot accept').toBe(403);
    expect((await status('publisher', 'ready')).status, 'cannot skip steps').toBeGreaterThanOrEqual(400);
    expect((await status('publisher', 'accepted')).status).toBe(201);
    expect((await status('publisher', 'printing')).status).toBe(201);
    expect((await status('publisher', 'ready')).status).toBe(201);
    expect((await status('publisher', 'delivered')).status, 'publisher cannot mark delivered').toBe(403);
    expect((await status('manager', 'delivered')).status, 'the receiving side confirms delivery').toBe(201);
    expect((await status('publisher', 'cancelled')).status, 'delivered is final').toBeGreaterThanOrEqual(400);
  });

  it('allocates publisher-portal payments to orders and reverses them on edit/delete', async () => {
    const paid = async () => Number((await db.query(`SELECT paid_amount FROM book_orders WHERE id = $1`, [orderId])).rows[0].paid_amount);
    const before = await paid();
    expect((await call('POST', '/publisher/payments', 'manager', { branch: 'E2E filial', amount: 1000 })).status).toBe(403);
    const added = await call('POST', '/publisher/payments', 'warehouse', { branch: 'E2E filial', amount: 5000, orderId });
    expect(added.status).toBe(201);
    expect(await paid(), 'payment goes to the chosen order').toBe(before + 5000);
    const payId = added.data.id;
    expect((await call('PATCH', `/publisher/payments/${payId}`, 'warehouse', { amount: 8000 })).status).toBe(200);
    expect(await paid(), 'edit reverses the old amount first').toBe(before + 8000);
    expect((await call('PATCH', `/publisher/payments/${payId}`, 'warehouse', { amount: 0 })).status).toBe(400);
    expect((await call('DELETE', `/publisher/payments/${payId}`, 'warehouse')).status).toBe(200);
    expect(await paid(), 'delete restores the order').toBe(before);
    expect((await call('DELETE', `/publisher/payments/${payId}`, 'warehouse')).status).toBe(404);
    expect((await call('POST', '/publisher/payments', 'warehouse', { branch: 'Boşqa filial', amount: 1000, orderId })).status, 'order of another branch').toBe(400);
  });

  it('lets a branch see only its own orders, and the warehouse cancel/deliver', async () => {
    const own = await call('POST', '/book-orders', 'branch', {
      items: [{ bookId, quantity: 1 }],
      branch: 'E2E filial (branch)',
    });
    expect(own.status).toBe(201);
    const mine = await call('GET', '/book-orders', 'branch');
    expect(mine.status).toBe(200);
    const rows = Array.isArray(mine.data) ? mine.data : mine.data.items;
    expect(rows.some((row: { id: number }) => row.id === own.data.id)).toBe(true);
    expect(rows.some((row: { id: number }) => row.id === orderId), "branch must not see the manager's order").toBe(false);
    expect((await call('GET', `/book-orders/${orderId}`, 'branch')).status).toBe(404);
    expect((await call('POST', `/book-orders/${orderId}/status`, 'branch', { status: 'cancelled' })).status).toBeGreaterThanOrEqual(400);
    expect((await call('POST', `/book-orders/${own.data.id}/status`, 'warehouse', { status: 'cancelled' })).status).toBe(201);
  });

  it('records payments and does not let the paid amount decrease', async () => {
    const pay = (amount: number) => call('PATCH', `/book-orders/${orderId}/payment`, 'manager', { paidAmount: amount });
    expect((await pay(10000)).status).toBe(200);
    expect((await pay(5000)).status, 'paid amount cannot go down').toBeGreaterThanOrEqual(400);
    expect((await call('PATCH', `/book-orders/${orderId}/payment`, 'publisher', { paidAmount: 20000 })).status).toBe(403);
  });

  it('runs the exam flow in the examiner/manager cabinet (examiner opens, the tablet account only solves)', async () => {
    for (const level of [1, 2, 3]) {
      for (let n = 0; n < 15; n += 1) {
        await db.query(
          'INSERT INTO exam_questions (subject, level, position, prompt, answer, topic) VALUES ($1, $2, $3, $4, $5, $6)',
          ['E2E Fan', level, n, `E2E savol ${level}-${n}`, `javob ${level}-${n}`, 'E2E Mavzu'],
        );
      }
    }
    const created = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent)
       VALUES ('E2E O‘quvchi', '901112233', ARRAY['E2E Fan'], true) RETURNING id`,
    );
    const id: string = created.rows[0].id;

    const queue = await call('GET', '/students/exam/queue', 'manager');
    expect(queue.status).toBe(200);
    expect(queue.data.students.some((student: { id: string }) => student.id === id)).toBe(true);
    expect((await call('GET', '/students/exam/queue', 'publisher')).status).toBe(403);
    expect((await call('GET', '/students/exam/queue', 'tablet')).status, 'tablet cannot read the queue').toBe(403);
    expect((await call('POST', `/students/${id}/start`, 'tablet', { subject: 'E2E Fan' })).status, 'tablet cannot start tests').toBe(403);

    expect((await call('GET', `/students/${id}/test`, 'examiner')).status, 'no test before start').toBe(409);
    expect((await call('POST', `/students/${id}/start`, 'publisher', { subject: 'E2E Fan' })).status).toBe(403);
    expect((await call('POST', `/students/${id}/start`, 'manager', { subject: 'E2E Fan' })).status, 'only the examiner starts tests').toBe(403);
    expect((await call('POST', `/students/${id}/start`, 'examiner', { subject: 'Yöq fan' })).status).toBe(400);

    const started = await call('POST', `/students/${id}/start`, 'examiner', { subject: 'E2E Fan' });
    expect(started.status).toBe(200);
    expect(started.data.examStatus).toBe('in_progress');

    expect((await call('GET', `/students/${id}/test`, 'tablet')).status, 'tablet gets the opened test').toBe(200);
    const test = await call('GET', `/students/${id}/test`, 'examiner');
    expect(test.status).toBe(200);
    expect(test.data.questions).toHaveLength(45);
    expect(JSON.stringify(test.data)).not.toMatch(/answerIndex|"answer"/);

    const cancelled = await call('POST', `/students/${id}/cancel-test`, 'examiner');
    expect(cancelled.status).toBe(200);
    expect(cancelled.data.examStatus).toBe('waiting');
    expect((await call('GET', `/students/${id}/test`, 'examiner')).status).toBe(409);

    expect((await call('POST', `/students/${id}/start`, 'examiner', { subject: 'E2E Fan' })).status).toBe(200);
    const stored = await db.query('SELECT test_questions FROM student_intakes WHERE id = $1', [id]);
    const correct: number[] = stored.rows[0].test_questions.map((q: { answerIndex: number }) => q.answerIndex);

    expect((await call('POST', `/students/${id}/tests`, 'examiner', { subject: 'E2E Fan', answers: [0] })).status, 'all questions required').toBe(400);
    const answers = correct.map((answer, index) => (index < 2 ? (answer + 1) % 4 : answer));
    const done = await call('POST', `/students/${id}/tests`, 'manager', { subject: 'E2E Fan', answers });
    expect(done.status).toBe(201);
    expect(done.data).toMatchObject({ score: 43, total: 45, reached_level: 4, status: 'tested' });
    expect((await call('POST', `/students/${id}/tests`, 'manager', { subject: 'E2E Fan', answers: correct })).status, 'cannot submit twice').toBe(409);

    const student = await call('GET', `/students/${id}`, 'manager');
    expect(student.data.testResults[0]).toMatchObject({ subject: 'E2E Fan', score: 43, reached_level: 4 });
    expect(student.data.testResults[0].analysis.topics[0]).toMatchObject({ topic: 'E2E Mavzu', correct: 43, total: 45 });
    expect(student.data.testResults[0].analysis.levels[0]).toMatchObject({ level: 1, correct: 13, total: 15 });
    expect(student.data.examStatus).toBe('completed');
    expect((await call('GET', `/students/${id}/group-suggestions`, 'manager')).status).toBe(200);

    // vaqt chegarasi va daraja sharti: 1-bosqichda kamida 5 ta to'g'ri bo'lmasa test to'xtaydi
    const limited = (await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent)
       VALUES ('E2E Vaqtli', '901112244', ARRAY['E2E Fan'], true) RETURNING id`,
    )).rows[0].id as string;
    expect((await call('POST', `/students/${limited}/start`, 'examiner', { subject: 'E2E Fan', timeLimitMin: 2 })).status, 'time limit below 5 min').toBe(400);
    expect((await call('POST', `/students/${limited}/start`, 'examiner', { subject: 'E2E Fan', timeLimitMin: 30, minCorrect: 5 })).status).toBe(200);
    const limitedTest = await call('GET', `/students/${limited}/test`, 'tablet');
    expect(limitedTest.data).toMatchObject({ timeLimitMin: 30, minCorrect: 5, remainingSec: null });
    const begun = await call('POST', `/students/${limited}/test-begin`, 'tablet');
    expect(begun.status).toBe(200);
    expect(begun.data.remainingSec).toBeGreaterThan(1700);
    const limitedKey: number[] = (await db.query('SELECT test_questions FROM student_intakes WHERE id = $1', [limited])).rows[0]
      .test_questions.map((q: { answerIndex: number }) => q.answerIndex);
    const firstLevel = limitedKey.slice(0, 15).map((answer, index) => (index < 4 ? answer : (answer + 1) % 4));
    expect((await call('POST', `/students/${limited}/tests`, 'tablet', { subject: 'E2E Fan', answers: firstLevel.slice(0, 5) })).status, 'incomplete answers before the stop rule').toBe(400);
    const goodLevel = limitedKey.slice(0, 15);
    const passed = await call('POST', `/students/${limited}/test-level`, 'tablet', { subject: 'E2E Fan', answers: goodLevel });
    expect(passed.data).toEqual({ stopped: false });
    const stopped = await call('POST', `/students/${limited}/test-level`, 'tablet', { subject: 'E2E Fan', answers: firstLevel });
    expect(stopped.status).toBe(200);
    expect(stopped.data.stopped).toBe(true);
    expect(stopped.data.result).toMatchObject({ score: 4, total: 45, reached_level: 1, ended: 'stopped' });
    expect((await call('GET', `/students/${limited}`, 'manager')).data.testResults[0]).toMatchObject({ ended: 'stopped' });

    // vaqt tugasa, to'liq bo'lmagan javoblar ham qabul qilinadi
    const timed = (await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent)
       VALUES ('E2E Vaqt tugadi', '901112255', ARRAY['E2E Fan'], true) RETURNING id`,
    )).rows[0].id as string;
    expect((await call('POST', `/students/${timed}/start`, 'examiner', { subject: 'E2E Fan', timeLimitMin: 5, minCorrect: 3 })).status).toBe(200);
    await call('POST', `/students/${timed}/test-begin`, 'tablet');
    expect((await call('POST', `/students/${timed}/tests`, 'tablet', { subject: 'E2E Fan', answers: [0, 0] })).status, 'time not over yet').toBe(400);
    await db.query(`UPDATE student_intakes SET test_started_at = now() - interval '6 minutes' WHERE id = $1`, [timed]);
    const late = await call('POST', `/students/${timed}/tests`, 'tablet', { subject: 'E2E Fan', answers: [0, 0] });
    expect(late.status).toBe(201);
    expect(late.data).toMatchObject({ total: 45, ended: 'time' });

    // guruhga qo'shilganda o'qituvchiga natija va zaif mavzular bildirishnomasi boradi
    const teacher = (await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id) VALUES ('E2E ustoz2', 'e2e-ustoz2@test.local', 'x', 'teacher', ${filialId}) RETURNING id`,
    )).rows[0].id;
    const teachers = await call('GET', '/groups/teachers', 'manager');
    expect(teachers.data.some((t: { id: number }) => t.id === teacher)).toBe(true);
    const adminId = (await db.query(`SELECT id FROM users WHERE email = $1`, [emailOf('superadmin')])).rows[0].id;
    expect((await call('POST', '/groups', 'manager', { name: 'E2E Guruh T', subject: 'E2E Fan', level: 3, teacherId: adminId })).status, 'only teachers').toBe(400);
    const group = await call('POST', '/groups', 'manager', { name: 'E2E Guruh T', subject: 'E2E Fan', level: 3, teacherId: teacher });
    expect(group.status).toBe(201);
    expect(group.data).toMatchObject({ teacherId: teacher, teacherName: 'E2E ustoz2' });
    expect((await call('POST', `/groups/${group.data.id}/members`, 'manager', { studentId: id })).status).toBe(201);
    const notice = await db.query(`SELECT title, body FROM user_notifications WHERE user_id = $1 AND kind = 'student_added'`, [teacher]);
    expect(notice.rows).toHaveLength(1);
    expect(notice.rows[0].title).toContain('E2E O‘quvchi');
    expect(notice.rows[0].body).toContain('E2E Fan: 43/45');
    expect(notice.rows[0].body).toContain('1-daraja 13/15');
    expect(notice.rows[0].body).toContain('Zaif mavzular: E2E Mavzu (43/45)');
    await call('POST', `/groups/${group.data.id}/members`, 'manager', { studentId: id });
    expect((await db.query(`SELECT 1 FROM user_notifications WHERE user_id = $1`, [teacher])).rowCount, 'no duplicate notice').toBe(1);
    // o'qituvchi jurnali: guruh va o'quvchi avtomatik paydo bo'ladi
    const journal = await db.query(
      `SELECT g.id, g.name, t.user_id AS "teacherUserId",
              (SELECT count(*)::int FROM school_students s WHERE s.group_id = g.id AND s.is_active AND s.intake_id = $2) AS active
       FROM school_groups g JOIN teachers t ON t.id = g.teacher_id WHERE g.admin_group_id = $1`,
      [group.data.id, id],
    );
    expect(journal.rows[0]).toMatchObject({ name: 'E2E Guruh T', teacherUserId: teacher, active: 1 });
    const student2 = await db.query(`SELECT admission_level FROM school_students WHERE intake_id = $1`, [id]);
    expect(student2.rows[0].admission_level).toBe('E2E Fan: 4-daraja');
    const renamed = await call('PATCH', `/groups/${group.data.id}`, 'manager', { name: 'E2E Guruh T2' });
    expect(renamed.status).toBe(200);
    expect((await db.query(`SELECT name FROM school_groups WHERE admin_group_id = $1`, [group.data.id])).rows[0].name).toBe('E2E Guruh T2');
    // jadval: menejer guruhidan o'qituvchi jurnaliga ko'chadi
    const slots = [{ day_of_week: 3, start_time: '16:00', end_time: '17:30' }, { day_of_week: 1, start_time: '14:00', end_time: '15:30' }];
    expect((await call('PATCH', `/groups/${group.data.id}`, 'manager', { schedule: [{ day_of_week: 1, start_time: '15:00', end_time: '14:00' }] })).status, 'end before start').toBe(400);
    expect((await call('PATCH', `/groups/${group.data.id}`, 'manager', { schedule: [slots[0], slots[0]] })).status, 'duplicate day').toBe(400);
    const scheduled = await call('PATCH', `/groups/${group.data.id}`, 'manager', { schedule: slots });
    expect(scheduled.status).toBe(200);
    expect(scheduled.data.schedule.map((slot: { day_of_week: number }) => slot.day_of_week), 'sorted by day').toEqual([1, 3]);
    expect((await db.query(`SELECT schedule FROM school_groups WHERE admin_group_id = $1`, [group.data.id])).rows[0].schedule).toEqual([slots[1], slots[0]]);
    expect((await call('PATCH', `/groups/${group.data.id}`, 'manager', { name: 'E2E Guruh T2' })).data.schedule, 'kept when omitted').toHaveLength(2);
    // dars rejalari jadvaldagi kunlarga avtomatik yaratiladi, jadval o'zgarsa moslanadi
    const planDays = async () => (await db.query(
      `SELECT DISTINCT extract(isodow FROM lesson_date)::int AS d FROM lesson_plans p JOIN school_groups g ON g.id = p.group_id
       WHERE g.admin_group_id = $1 AND p.lesson_date >= CURRENT_DATE ORDER BY d`, [group.data.id],
    )).rows.map((row: { d: number }) => row.d);
    expect(await planDays()).toEqual([1, 3]);
    const plans = await db.query(
      `SELECT p.topic FROM lesson_plans p JOIN school_groups g ON g.id = p.group_id WHERE g.admin_group_id = $1 AND p.lesson_date >= CURRENT_DATE`, [group.data.id],
    );
    expect(plans.rowCount).toBeGreaterThanOrEqual(4);
    expect(plans.rows.every((row: { topic: string }) => row.topic === 'Mavzu kiritilmagan')).toBe(true);
    await call('PATCH', `/groups/${group.data.id}`, 'manager', { schedule: [slots[0]] });
    expect(await planDays(), 'removed day plans are dropped').toEqual([3]);
    await call('PATCH', `/groups/${group.data.id}`, 'manager', { schedule: slots });
    expect(await planDays()).toEqual([1, 3]);
    const stillIn = await db.query(`SELECT count(*)::int AS n FROM school_students WHERE intake_id = $1 AND is_active`, [id]);
    expect(stillIn.rows[0].n).toBe(1);
    expect((await call('DELETE', `/groups/${group.data.id}/members/${id}`, 'manager', { reason: 'finished' })).status).toBe(200);
    expect((await db.query(`SELECT count(*)::int AS n FROM school_students WHERE intake_id = $1 AND is_active`, [id])).rows[0].n).toBe(0);
    expect((await call('POST', `/groups/${group.data.id}/members`, 'manager', { studentId: id })).status).toBe(201);
    expect((await db.query(`SELECT count(*)::int AS n FROM school_students WHERE intake_id = $1 AND is_active`, [id])).rows[0].n, 're-add reactivates').toBe(1);
    const noTeacher = await call('PATCH', `/groups/${group.data.id}`, 'manager', { teacherId: null });
    expect(noTeacher.data.teacherId).toBeNull();
    expect((await db.query(`SELECT count(*)::int AS n FROM school_students WHERE intake_id = $1 AND is_active`, [id])).rows[0].n, 'hidden without teacher').toBe(0);
  });

  it('searches, filters and paginates lists on the server', async () => {
    for (let n = 1; n <= 25; n += 1) {
      await db.query(
        `INSERT INTO student_intakes (full_name, phone1, grade, subjects, consent)
         VALUES ($1, $2, $3, ARRAY['E2E Fan'], true)`,
        [`E2E Sahifa ${String(n).padStart(2, '0')}`, `9015550${String(n).padStart(3, '0')}`, n <= 10 ? '9-sinf' : '10-sinf'],
      );
    }
    const list = (query: string, role = 'manager') => call('GET', `/students?${query}`, role);
    const all = 'q=e2e%20sahifa&pageSize=10';

    const first = await list(`${all}&page=1`);
    expect(first.status).toBe(200);
    expect(first.data).toMatchObject({ total: 25, page: 1, pageSize: 10 });
    expect(first.data.items).toHaveLength(10);
    expect((await list(`${all}&page=3`)).data.items).toHaveLength(5);
    expect((await list(`${all}&page=9`)).data.items).toHaveLength(0);

    const ids = new Set([
      ...(await list(`${all}&page=1`)).data.items.map((s: { id: string }) => s.id),
      ...(await list(`${all}&page=2`)).data.items.map((s: { id: string }) => s.id),
      ...(await list(`${all}&page=3`)).data.items.map((s: { id: string }) => s.id),
    ]);
    expect(ids.size, 'pages do not overlap').toBe(25);

    expect((await list('q=e2e%20sahifa%2007&page=1')).data.total).toBe(1);
    expect((await list('q=9015550012&page=1')).data.total, 'search by phone').toBe(1);
    expect((await list(`${all}&page=1&grade=9-sinf`)).data.total).toBe(10);
    expect((await list(`${all}&page=1&subject=${encodeURIComponent('E2E Fan')}`)).data.total).toBe(25);
    expect((await list('q=%25&page=1')).data.total, 'LIKE wildcards are escaped').toBe(0);
    expect((await list('page=1&pageSize=5000')).data.pageSize, 'page size is capped').toBe(100);
    expect(Array.isArray((await list('q=e2e')).data), 'no page => legacy array').toBe(true);
    expect((await list('page=1', 'publisher')).status).toBe(403);

    const shapes: [string, string][] = [
      ['/groups?page=1&pageSize=5', 'manager'],
      ['/finance/payments?page=1&pageSize=5&from=2020-01-01', 'manager'],
      ['/finance/expenses?page=1&pageSize=5&from=2020-01-01', 'superadmin'],
      ['/finance/debts?page=1&pageSize=5', 'manager'],
      ['/book-orders?page=1&pageSize=5', 'manager'],
      ['/books?page=1&pageSize=5', 'manager'],
      ['/users?page=1&pageSize=5', 'superadmin'],
      ['/exam/questions?page=1&pageSize=5', 'superadmin'],
      ['/applications?page=1&pageSize=5', 'superadmin'],
    ];
    for (const [path, role] of shapes) {
      const response = await call('GET', path, role);
      expect(response.status, path).toBe(200);
      expect(response.data, path).toMatchObject({ page: 1, pageSize: 5 });
      expect(Array.isArray(response.data.items), path).toBe(true);
      expect(response.data.items.length).toBeLessThanOrEqual(5);
      expect(typeof response.data.total, path).toBe('number');
    }
    const payments = await call('GET', '/finance/payments?page=1&pageSize=5&from=2020-01-01', 'manager');
    expect(typeof payments.data.totalAmount).toBe('number');
    const debts = await call('GET', '/finance/debts?page=1&pageSize=2', 'manager');
    expect(debts.data.totals.students).toBe(debts.data.total);
    expect((await call('GET', '/users?page=1&role=publisher&q=e2e', 'superadmin')).data.items.every((u: { role: string }) => u.role === 'publisher')).toBe(true);
    expect((await call('GET', '/book-orders?payment=bogus', 'manager')).status).toBe(400);
    const active = await call('GET', '/book-orders?page=1&status=active&payment=unpaid&q=1', 'manager');
    expect(active.status).toBe(200);
    expect(active.data.items.every((o: { status: string }) => !['delivered', 'cancelled'].includes(o.status))).toBe(true);
    const counts = await call('GET', '/book-orders/counts', 'manager');
    expect(counts.status).toBe(200);
    expect(counts.data.all).toBeGreaterThanOrEqual(counts.data.active);
  });

  it('assigns step-by-step tasks and notifies the assignee and the director', async () => {
    const me = await call('GET', '/my-notifications', 'manager');
    expect(me.status).toBe(200);
    const assignees = await call('GET', '/tasks/assignees', 'superadmin');
    const manager = assignees.data.find((u: { fullName: string }) => u.fullName === 'E2E manager');
    expect(manager, 'manager is assignable').toBeTruthy();
    const managerView = await call('GET', '/tasks/assignees', 'manager');
    expect(managerView.status).toBe(200);
    expect(managerView.data.some((u: { role: string }) => u.role === 'manager' || u.role === 'superadmin')).toBe(false);
    expect((await call('POST', '/tasks', 'manager', { title: 'x y', assigneeId: manager.id, steps: [{ title: 'a' }] })).status).toBe(400);
    expect((await call('GET', '/tasks/assignees', 'examiner')).status).toBe(403);
    expect((await call('POST', '/tasks', 'superadmin', { title: 'E2E vazifa', assigneeId: manager.id, steps: [] })).status).toBe(400);

    const created = await call('POST', '/tasks', 'superadmin', {
      title: 'E2E vazifa',
      assigneeId: manager.id,
      dueDate: '2099-01-01',
      steps: [{ title: 'Birinçi' }, { title: 'Ikkinçi' }],
    });
    expect(created.status).toBe(201);
    const task = Array.isArray(created.data) ? created.data[0] : created.data;
    expect(task).toMatchObject({ status: 'pending', totalSteps: 2, progress: 0 });
    const [first, second] = task.steps;

    const inbox = await call('GET', '/my-notifications?unread=true', 'manager');
    expect(inbox.data.unread).toBeGreaterThanOrEqual(1);
    expect(inbox.data.items.some((n: { title: string }) => n.title.includes('E2E vazifa'))).toBe(true);

    expect((await call('GET', '/tasks', 'examiner')).data.some((t: { title: string }) => t.title === 'E2E vazifa')).toBe(false);
    expect((await call('GET', `/tasks/${task.id}`, 'examiner')).status).toBe(403);
    expect((await call('PATCH', `/tasks/${task.id}/steps/${first.id}/complete`, 'examiner')).status).toBe(403);
    expect((await call('PATCH', `/tasks/${task.id}/steps/${second.id}/complete`, 'manager')).status, 'order enforced').toBe(400);

    const half = await call('PATCH', `/tasks/${task.id}/steps/${first.id}/complete`, 'manager');
    expect(half.data).toMatchObject({ status: 'in_progress', doneSteps: 1, progress: 50 });
    const done = await call('PATCH', `/tasks/${task.id}/steps/${second.id}/complete`, 'manager');
    expect(done.data).toMatchObject({ status: 'completed', progress: 100 });
    expect((await call('PATCH', `/tasks/${task.id}/steps/${second.id}/complete`, 'manager')).status).toBe(400);

    const directorInbox = await call('GET', '/my-notifications', 'superadmin');
    expect(directorInbox.data.items.some((n: { kind: string }) => n.kind === 'task_completed')).toBe(true);

    expect((await call('POST', '/my-notifications/read-all', 'manager')).status).toBe(201);
    expect((await call('GET', '/my-notifications', 'manager')).data.unread).toBe(0);
    // tahrirlash, qayta tayinlash va muddat eslatmasi
    const second2 = await call('POST', '/tasks', 'superadmin', { title: 'E2E tahrir', assigneeId: manager.id, dueDate: '2000-01-01', steps: [{ title: 'Bir' }] });
    const tid = (Array.isArray(second2.data) ? second2.data[0] : second2.data).id;
    expect((await call('PATCH', `/tasks/${tid}`, 'manager', { title: 'nope nope' })).status).toBe(403);
    const edited = await call('PATCH', `/tasks/${tid}`, 'superadmin', { title: 'E2E tahrir 2', dueDate: '', addSteps: [{ title: 'Ikki' }] });
    expect(edited.data).toMatchObject({ title: 'E2E tahrir 2', dueDate: null, totalSteps: 2 });
    expect((await call('PATCH', `/tasks/${tid}`, 'superadmin', { assigneeId: 999999 })).status).toBe(400);
    const examinerId = assignees.data.find((u: { fullName: string }) => u.fullName === 'E2E examiner').id;
    const moved = await call('PATCH', `/tasks/${tid}`, 'superadmin', { assigneeId: examinerId });
    expect(moved.data.assigneeId).toBe(examinerId);
    expect((await call('GET', '/my-notifications', 'examiner')).data.items.some((n: { title: string }) => n.title.includes('E2E tahrir 2'))).toBe(true);
    expect((await call('GET', '/my-notifications', 'manager')).data.items.some((n: { kind: string }) => n.kind === 'task_revoked')).toBe(true);
    await call('PATCH', `/tasks/${tid}`, 'superadmin', { dueDate: '2000-01-01' });
    const due1 = await call('GET', '/my-notifications', 'examiner');
    expect(due1.data.items.filter((n: { kind: string }) => n.kind === 'task_due')).toHaveLength(1);
    const due2 = await call('GET', '/my-notifications', 'examiner');
    expect(due2.data.items.filter((n: { kind: string }) => n.kind === 'task_due'), 'one reminder per day').toHaveLength(1);
    expect((await call('DELETE', `/tasks/${tid}`, 'superadmin')).status).toBe(200);

    const stats = await call('GET', '/tasks/stats', 'superadmin');
    expect(stats.status).toBe(200);
    const mine = stats.data.byAssignee.find((r: { assigneeId: number }) => r.assigneeId === manager.id);
    expect(mine).toMatchObject({ total: 1, completed: 1, completionRate: 100, overdue: 0 });
    expect(stats.data.totals.completed).toBeGreaterThanOrEqual(1);
    expect((await call('GET', '/tasks/stats', 'manager')).status).toBe(403);
    expect((await call('DELETE', `/tasks/${task.id}`, 'superadmin')).status).toBe(200);
  });

  it('attaches uploaded images to tasks, rejects foreign URLs and removes unused files', async () => {
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    const upload = async () => {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), 'vazifa.png');
      const response = await fetch(`${BASE}/uploads/image`, { method: 'POST', headers: { authorization: `Bearer ${tokens.superadmin}` }, body: form });
      expect(response.status).toBe(201);
      return ((await response.json()) as { url: string }).url;
    };
    const served = async (url: string) => (await fetch(`${BASE}${url}`)).status;
    const assignees = await call('GET', '/tasks/assignees', 'superadmin');
    const manager = assignees.data.find((u: { fullName: string }) => u.fullName === 'E2E manager');
    const one = (await upload());
    const two = (await upload());
    expect(await served(one)).toBe(200);

    // Faqat o'zimiz yuklagan rasm manzillari qabul qilinadi.
    const base = { title: 'E2E rasmli vazifa', assigneeId: manager.id, steps: [{ title: 'Bir' }] };
    for (const bad of ['http://example.com/x.png', '/uploads/../.env', '/uploads/x.exe', 'data:image/png;base64,AAAA']) {
      expect((await call('POST', '/tasks', 'superadmin', { ...base, images: [bad] })).status, bad).toBe(400);
    }
    expect((await call('POST', '/tasks', 'superadmin', { ...base, images: Array(7).fill(one) })).status, 'too many').toBe(400);

    const created = await call('POST', '/tasks', 'superadmin', { ...base, images: [one, one, two] });
    expect(created.status).toBe(201);
    const task = Array.isArray(created.data) ? created.data[0] : created.data;
    expect(task.images, 'duplicates removed').toEqual([one, two]);
    expect((await call('GET', `/tasks/${task.id}`, 'manager')).data.images).toEqual([one, two]);

    // Boshqa vazifa ham shu rasmni ishlatadi: birinchisidan olib tashlansa fayl o'chmaydi.
    const shared = await call('POST', '/tasks', 'superadmin', { ...base, images: [one] });
    const sharedId = (Array.isArray(shared.data) ? shared.data[0] : shared.data).id;
    const trimmed = await call('PATCH', `/tasks/${task.id}`, 'superadmin', { images: [one] });
    expect(trimmed.data.images).toEqual([one]);
    expect(await served(two), 'unused file removed').toBe(404);
    expect(await served(one)).toBe(200);
    expect((await call('PATCH', `/tasks/${task.id}`, 'superadmin', { title: 'E2E rasmli 2' })).data.images, 'images kept when not sent').toEqual([one]);
    expect((await call('PATCH', `/tasks/${task.id}`, 'manager', { images: [] })).status).toBe(403);

    expect((await call('DELETE', `/tasks/${task.id}`, 'superadmin')).status).toBe(200);
    expect(await served(one), 'still used by the other task').toBe(200);
    expect((await call('DELETE', `/tasks/${sharedId}`, 'superadmin')).status).toBe(200);
    expect(await served(one), 'last user gone').toBe(404);
  });

  it('reports attendance and notifies parents about absences', async () => {
    const date = '2099-02-03';
    const teacher = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id) VALUES ('E2E ustoz', 'e2e-ustoz@test.local', 'x', 'teacher', ${filialId}) RETURNING id`,
    );
    await db.query(`INSERT INTO teachers (user_id) VALUES ($1)`, [teacher.rows[0].id]);
    const intake = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, father_phone, subjects, consent)
       VALUES ('E2E Davomat', '901110000', '+998 90 111 22 33', ARRAY['E2E Fan'], true) RETURNING id`,
    );
    const group = await db.query(
      `INSERT INTO school_groups (name, teacher_id, filial_id)
       VALUES ('E2E davomat guruh', (SELECT id FROM teachers WHERE user_id = $1), (SELECT id FROM filials ORDER BY id LIMIT 1)) RETURNING id`,
      [teacher.rows[0].id],
    );
    const stu = await db.query(
      `INSERT INTO school_students (group_id, full_name, intake_id) VALUES ($1, 'E2E Davomat', $2), ($1, 'E2E Ikkinchi', NULL) RETURNING id, full_name`,
      [group.rows[0].id, intake.rows[0].id],
    );
    const lesson = await db.query(
      `INSERT INTO lesson_plans (group_id, lesson_date, topic, created_by) VALUES ($1, $2, 'E2E', $3) RETURNING id`,
      [group.rows[0].id, date, teacher.rows[0].id],
    );
    for (const row of stu.rows) {
      await db.query(`INSERT INTO lesson_journal_entries (lesson_id, student_id, attendance) VALUES ($1, $2, 'absent')`, [lesson.rows[0].id, row.id]);
    }
    const gid = group.rows[0].id;

    expect((await call('GET', '/attendance', 'examiner')).status).toBe(403);
    const report = await call('GET', `/attendance?from=2099-02-01&to=2099-02-28&groupId=${gid}`, 'manager');
    expect(report.status).toBe(200);
    expect(report.data.summary).toMatchObject({ students: 2, lessons: 2, absent: 2, rate: 0 });
    const paged = await call('GET', `/attendance?page=1&pageSize=1&from=2099-02-01&to=2099-02-28&groupId=${gid}&q=davomat`, 'superadmin');
    expect(paged.data).toMatchObject({ total: 1, page: 1, pageSize: 1 });
    expect((await call('GET', '/attendance?from=bad', 'superadmin')).status).toBe(400);

    const absent = await call('GET', `/attendance/absent?date=${date}&groupId=${gid}`, 'manager');
    expect(absent.data).toHaveLength(2);
    const withPhone = absent.data.find((r: { fullName: string }) => r.fullName === 'E2E Davomat');
    expect(withPhone).toMatchObject({ canNotify: true, notified: false });
    const ids = absent.data.map((r: { id: number }) => r.id);

    const sent = await call('POST', '/attendance/absence-notices', 'manager', { date, studentIds: ids });
    expect(sent.status).toBe(200);
    expect(sent.data.summary.skipped).toBe(1);
    expect(sent.data.summary.sent + sent.data.summary.logged).toBe(1);
    const again = await call('POST', '/attendance/absence-notices', 'manager', { date, studentIds: ids });
    expect(again.data.summary.sent + again.data.summary.logged, 'no duplicate notice').toBe(0);
    expect((await call('GET', `/attendance/absent?date=${date}&groupId=${gid}`, 'manager')).data.find((r: { id: number }) => r.id === withPhone.id).notified).toBe(true);
    expect((await call('POST', '/attendance/absence-notices', 'manager', { date: '2099-03-03', studentIds: ids })).status).toBe(400);
  });

  it('records CEFR results as a finished test and keeps older waiting students in the queue', async () => {
    const created = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent, claimed_cefr, created_at)
       VALUES ('E2E CEFR o‘quvchi', '901112255', ARRAY['Ingliz tili'], true, 'B1', now() - interval '3 days') RETURNING id`,
    );
    const id: string = created.rows[0].id;

    const before = await call('GET', '/students/exam/queue', 'examiner');
    expect(before.data.students.some((student: { id: string }) => student.id === id), 'waiting student from 3 days ago is still queued').toBe(true);

    const skills = [{ skill: 'listening', correct: 8, total: 10 }, { skill: 'reading', correct: 7, total: 10 }];
    expect((await call('POST', `/students/${id}/cefr-result`, 'examiner', { skills: [skills[0]] })).status).toBe(400);
    const saved = await call('POST', `/students/${id}/cefr-result`, 'examiner', { skills });
    expect(saved.status).toBe(200);
    expect(saved.data.confirmed).toBe(true);

    const student = await call('GET', `/students/${id}`, 'manager');
    expect(student.data.examStatus).toBe('completed');
    expect(student.data.status).toBe('tested');
    expect(student.data.testResults[0]).toMatchObject({ subject: 'Ingliz tili', score: 15, total: 20, reached_level: 2 });

    const after = await call('GET', `/students/exam/queue`, 'examiner');
    const row = after.data.students.find((entry: { id: string }) => entry.id === id);
    expect(row, 'finished today → visible in the completed list').toBeTruthy();
    expect(row.examStatus).toBe('completed');
  });

  it('keeps partly tested students (other subjects left) in the queue on later days', async () => {
    const created = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent, status, exam_status, test_results, created_at)
       VALUES ('E2E Yarim test', '901112266', ARRAY['E2E Fan', 'E2E Fan 2'], true, 'testing', 'completed',
               jsonb_build_array(jsonb_build_object('subject', 'E2E Fan', 'score', 5, 'total', 10, 'reached_level', 1,
                                 'completed_at', (now() - interval '2 days')::text)),
               now() - interval '3 days') RETURNING id`,
    );
    const id: string = created.rows[0].id;
    const queue = await call('GET', '/students/exam/queue', 'examiner');
    expect(queue.data.students.some((student: { id: string }) => student.id === id), 'student with untested subjects stays visible').toBe(true);
  });

  it('keeps tablet state on the server: one device per tablet, random free assignment, forward-only phases', async () => {
    const student = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, subjects, consent)
       VALUES ('E2E Planshet o‘quvchi', '901112244', ARRAY['E2E Fan'], true) RETURNING id`,
    );
    const studentId: string = student.rows[0].id;
    const list = await call('GET', '/exam-tablets', 'tablet');
    expect(list.status).toBe(200);
    expect(list.data).toHaveLength(5);
    expect((await call('GET', '/exam-tablets', 'publisher')).status).toBe(403);
    expect(list.data.every((tablet: Record<string, unknown>) => !('deviceId' in tablet))).toBe(true);

    const assign = (role: string) =>
      call('POST', '/exam-tablets/assign', role, { studentId, subject: 'E2E Fan', mode: 'placement' });
    expect((await assign('examiner')).status, 'no tablet is online yet').toBe(409);
    expect((await assign('tablet')).status).toBe(403);

    expect((await call('POST', '/exam-tablets/3/ping', 'tablet', { deviceId: 'e2e-device-aaaa' })).status).toBe(200);
    const taken = await call('POST', '/exam-tablets/3/ping', 'tablet', { deviceId: 'e2e-device-bbbb' });
    expect(taken.status, 'another device cannot take a live tablet').toBe(409);
    expect((await call('POST', '/exam-tablets/3/ping', 'tablet', { deviceId: 'e2e-device-aaaa' })).data.mine).toBe(true);
    expect((await call('POST', '/exam-tablets/3/ping', 'examiner', { deviceId: 'e2e-device-cccc' })).status).toBe(403);
    const mine = await call('GET', '/exam-tablets?deviceId=e2e-device-aaaa', 'tablet');
    expect(mine.data.find((tablet: { id: number }) => tablet.id === 3)).toMatchObject({ online: true, mine: true });

    const assigned = await assign('examiner');
    expect(assigned.status).toBe(200);
    expect(assigned.data.tabletId).toBe(3);
    expect((await assign('examiner')).status, 'student is already on a tablet').toBe(409);
    expect((await call('PATCH', '/exam-tablets/3/phase', 'tablet', { phase: 'psych' })).status).toBe(200);
    expect((await call('PATCH', '/exam-tablets/3/phase', 'tablet', { phase: 'psych' })).status, 'no going back').toBe(400);
    const state = await call('GET', '/exam-tablets', 'examiner');
    expect(state.data.find((tablet: { id: number }) => tablet.id === 3).assignment).toMatchObject({
      studentName: 'E2E Planshet o‘quvchi', phase: 'psych', mode: 'placement',
    });

    expect((await call('POST', '/exam-tablets/3/leave', 'tablet', { deviceId: 'e2e-device-bbbb' })).status).toBe(200);
    expect((await call('POST', '/exam-tablets/3/ping', 'tablet', { deviceId: 'e2e-device-bbbb' })).status, 'leave by a stranger changes nothing').toBe(409);
    expect((await call('DELETE', '/exam-tablets/3/assignment', 'examiner')).status).toBe(200);
    expect((await call('GET', '/exam-tablets', 'examiner')).data.find((tablet: { id: number }) => tablet.id === 3).assignment).toBeNull();
    expect((await call('POST', '/exam-tablets/3/leave', 'tablet', { deviceId: 'e2e-device-aaaa' })).status).toBe(200);
    expect((await call('POST', '/exam-tablets/3/ping', 'tablet', { deviceId: 'e2e-device-bbbb' })).status, 'freed after leave').toBe(200);
    expect((await call('POST', '/exam-tablets/9/ping', 'tablet', { deviceId: 'e2e-device-aaaa' })).status).toBe(404);
  });

  it('stores the CEFR claim, preferred times, CEFR result and survey in the database', async () => {
    const intake = {
      full_name: 'E2E CEFR öquvçi', phone1: '+998 90 111 22 33', extra_phones: ['+998 90 111 22 34'], birth_date: '2012-05-01',
      district: 'Urganç şahri', mahalla: 'Markaz', street: 'Köça', house_no: '1', school: '1-maktab', grade: '7-sinf',
      father_name: 'Ota', father_job: 'Iş', father_phone: '+998 90 111 22 35',
      mother_name: 'Ona', mother_job: 'Iş', mother_phone: '+998 90 111 22 36',
      courses: ['CEFR'], medium: 'Özbek', source: 'Instagram',
      claimed_cefr: 'B1', preferred_times: ['07:00–09:00', '16:00–18:00'],
    };
    expect((await call('POST', '/students', 'manager', { ...intake, claimed_cefr: 'Z9' })).status).toBe(400);
    expect((await call('POST', '/students', 'manager', { ...intake, preferred_times: ['Yarim tunda'] })).status).toBe(400);
    const created = await call('POST', '/students', 'manager', intake);
    expect(created.status).toBe(201);
    const id: string = created.data.id;
    const other = await call('POST', '/students', 'manager', { ...intake, full_name: 'E2E Fan öquvçi', courses: ['Kimyo'] });
    expect((await call('GET', `/students/${other.data.id}`, 'manager')).data.claimedCefr, 'claim is ignored without an English subject').toBeNull();

    const row = async () => (await call('GET', '/students/exam/queue', 'examiner')).data.students.find((student: { id: string }) => student.id === id);
    expect(await row()).toMatchObject({ claimedCefr: 'B1', preferredTimes: ['07:00–09:00', '16:00–18:00'], cefrOutcome: null, psychSubmitted: false });

    const skills = [{ skill: 'listening', correct: 8, total: 10 }, { skill: 'reading', correct: 5, total: 10 }];
    expect((await call('POST', `/students/${id}/cefr-result`, 'tablet', { skills })).status, 'tablet only for its own student').toBe(403);
    expect((await call('POST', `/students/${id}/survey`, 'tablet', { answers: { q1: 1 } })).status).toBe(403);
    expect((await call('POST', `/students/${id}/cefr-result`, 'publisher', { skills })).status).toBe(403);

    expect((await call('POST', '/exam-tablets/2/ping', 'tablet', { deviceId: 'e2e-device-cefr1' })).status).toBe(200);
    const assigned = await call('POST', '/exam-tablets/assign', 'examiner', { studentId: id, subject: 'Ingliz tili', mode: 'cefr', cefr: 'B1' });
    expect(assigned.status).toBe(200);
    expect((await call('POST', `/students/${id}/cefr-result`, 'tablet', { skills: [skills[0]] })).status, 'both skills required').toBe(400);
    expect((await call('POST', `/students/${id}/cefr-result`, 'tablet', { skills: [{ skill: 'reading', correct: 11, total: 10 }, skills[0]] })).status).toBe(400);
    const saved = await call('POST', `/students/${id}/cefr-result`, 'tablet', { skills });
    expect(saved.status).toBe(200);
    expect(saved.data).toMatchObject({ claimed: 'B1', confirmed: false });
    expect((await call('POST', `/students/${id}/cefr-result`, 'tablet', { skills: [skills[0], { skill: 'reading', correct: 7, total: 10 }] })).data.confirmed, '60%+ in both').toBe(true);
    expect((await call('POST', `/students/${id}/survey`, 'tablet', { answers: {} })).status).toBe(400);
    expect((await call('POST', `/students/${id}/survey`, 'tablet', { answers: { 'no-such-key': 1 } })).status, 'unknown keys only').toBe(400);
    const bank = await call('GET', '/psych-questions', 'tablet');
    expect(bank.status).toBe(200);
    expect(bank.data.length).toBeGreaterThan(10);
    expect(JSON.stringify(bank.data), 'flags are hidden from the student').not.toContain('flag');
    const first = bank.data[0];
    expect((await call('POST', `/students/${id}/survey`, 'tablet', { answers: { [first.id]: 0, 'old-key': 3, [bank.data[1].id]: 8 } })).status).toBe(200);
    const report = (await call('GET', `/students/${id}/profile`, 'manager')).data.psychReport;
    expect(report.answers).toHaveLength(1);
    expect(report.answers[0]).toMatchObject({ key: first.id, prompt: first.prompt, answer: first.options[0] });
    expect(await row()).toMatchObject({ cefrOutcome: { claimed: 'B1', confirmed: true }, psychSubmitted: true });
    const inList = async (psych: string) => {
      const res = await call('GET', `/students?psych=${psych}&q=E2E%20CEFR&page=1&pageSize=50`, 'manager');
      expect(res.status).toBe(200);
      return res.data.items.some((student: { id: string }) => student.id === id);
    };
    expect(await inList('done'), 'submitted survey is listed').toBe(true);
    expect(await inList('missing')).toBe(false);
    expect((await call('GET', `/students?q=E2E%20CEFR&page=1&pageSize=50`, 'manager')).data.items[0].psychFlags).toEqual(expect.any(Number));
    expect((await call('GET', `/students/${id}`, 'manager')).data).not.toHaveProperty('psych_answers');
  });

  it('student app account: payments, debt and exam results only for the linked student', async () => {
    const intake = await db.query(
      `INSERT INTO student_intakes (full_name, phone1, father_phone, subjects, consent, test_results)
       VALUES ('E2E Hisob', '901119999', '+998 90 111 22 33', ARRAY['E2E Fan'], true,
               '[{"subject":"E2E Fan","score":7,"total":10,"reached_level":2,"completed_at":"2026-01-02T10:00:00Z"}]'::jsonb) RETURNING id`,
    );
    const iid = intake.rows[0].id;
    const teacher = await db.query(`SELECT id FROM teachers LIMIT 1`);
    const group = await db.query(
      `INSERT INTO school_groups (name, teacher_id, filial_id) VALUES ('E2E hisob guruh', $1, (SELECT id FROM filials ORDER BY id LIMIT 1)) RETURNING id`,
      [teacher.rows[0].id],
    );
    const hash = await bcrypt.hash('HisobPass123', 10);
    await db.query(
      `INSERT INTO school_students (group_id, full_name, intake_id, access_code, password_hash) VALUES ($1, 'E2E Hisob', $2, 'E2EHISOB1', $3)`,
      [group.rows[0].id, iid, hash],
    );
    await db.query(`INSERT INTO payments (student_id, amount, method) VALUES ($1, 150000, 'cash')`, [iid]);

    const login = await fetch(`${BASE}/student/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accessCode: 'e2ehisob1', password: 'HisobPass123' }) });
    expect(login.status).toBe(201);
    const { accessToken } = await login.json();
    const account = await fetch(`${BASE}/student/account`, { headers: { authorization: `Bearer ${accessToken}` } });
    expect(account.status).toBe(200);
    expect(await account.json()).toMatchObject({
      linked: true,
      payments: [{ amount: 150000, method: 'cash' }],
      finance: { paid: 150000 },
      exams: [{ subject: 'E2E Fan', score: 7, total: 10, level: 2 }],
    });
    expect((await fetch(`${BASE}/student/account`)).status, 'needs a student token').toBe(401);
    expect((await call('GET', '/student/account', 'manager')).status, 'staff token is not a student').toBe(401);
  });

  it('lets author and superadmin manage psych questions, others cannot', async () => {
    const dto = { category: 'family', prompt: 'E2E savol?', options: [{ text: 'Ha' }, { text: 'Yöq', flag: true }] };
    expect((await call('GET', '/psych-questions/admin', 'manager')).status).toBe(403);
    expect((await call('POST', '/psych-questions', 'manager', dto)).status).toBe(403);
    expect((await call('POST', '/psych-questions', 'author', { ...dto, options: [{ text: 'Bitta' }] })).status).toBe(400);
    const created = await call('POST', '/psych-questions', 'author', dto);
    expect(created.status).toBe(201);
    const id = created.data.id;
    expect((await call('PATCH', `/psych-questions/${id}`, 'superadmin', { prompt: 'E2E yangilandi?' })).status).toBe(200);
    expect((await call('POST', `/psych-questions/${id}/move`, 'author', { direction: 'up' })).status).toBe(200);
    expect((await call('PATCH', `/psych-questions/${id}`, 'author', { isActive: false })).status).toBe(200);
    const student = await call('GET', '/psych-questions', 'tablet');
    expect(student.data.some((q: { prompt: string }) => q.prompt === 'E2E yangilandi?')).toBe(false);
    expect((await call('GET', '/psych-questions/admin', 'author')).data.some((q: { id: number }) => q.id === id)).toBe(true);
    expect((await call('DELETE', `/psych-questions/${id}`, 'author')).status).toBe(200);
  });

  it('stores role-specific profile fields, last login and locks after failed logins', async () => {
    const make = (extra: Record<string, unknown>) =>
      call('POST', '/users', 'superadmin', { fullName: 'E2E Profil', password: 'ProfilPass123', ...extra });
    const filialName: string = (await db.query('SELECT name FROM filials WHERE id = $1', [filialId])).rows[0].name;
    expect((await make({ email: 'e2e-prof1@test.local', role: 'branch' })).status, 'branch needs a filial').toBe(400);
    expect((await make({ email: 'e2e-prof2@test.local', role: 'publisher', filialId })).status, 'central roles have no filial').toBe(400);
    const branch = await make({ email: 'e2e-prof3@test.local', role: 'branch', filialId, position: 'Sotuvçi' });
    expect(branch.status).toBe(201);
    expect(branch.data).toMatchObject({ filialId, position: 'Sotuvçi', lastLoginAt: null });
    expect(branch.data.passwordChangedAt).not.toBeNull();
    expect(branch.data).not.toHaveProperty('passwordHash');
    const tablet = await make({ email: 'e2e-prof4@test.local', role: 'tablet', filialId });
    expect(tablet.status, 'one shared tablet account').toBe(201);

    const login = (password: string) =>
      call('POST', '/auth/login', undefined, { email: 'e2e-prof3@test.local', password });
    const ok = await login('ProfilPass123');
    expect(ok.status).toBe(200);
    expect(ok.data.user).toMatchObject({ role: 'branch', branchName: `${filialName} filiali` });
    await db.query(`UPDATE users SET failed_logins = 4 WHERE id = $1`, [branch.data.id]);
    const tripped = await login('xato-parol');
    expect(tripped.status).toBe(401);
    expect(tripped.data.retryAfterSeconds, 'timer starts on the attempt that trips the lock').toBeGreaterThan(0);
    const locked = await login('ProfilPass123');
    expect(locked.status, 'locked even with the right password').toBe(401);
    expect(locked.data.message).toContain('bloklangan');
    expect(locked.data.retryAfterSeconds).toBeGreaterThan(0);
    expect(locked.data.retryAfterSeconds).toBeLessThanOrEqual(60);
    // Blok davomidagi urinish blokni uzaytirmaydi: qolgan vaqt kamayadi, oshmaydi.
    const again = await login('xato-parol');
    expect(again.data.retryAfterSeconds).toBeLessThanOrEqual(locked.data.retryAfterSeconds);
    const listed = await call('GET', `/users?q=e2e-prof3`, 'superadmin');
    const row = (Array.isArray(listed.data) ? listed.data : listed.data.items)[0];
    expect(row.lockedUntil).not.toBeNull();
    expect(row.lastLoginAt).not.toBeNull();
    expect((await call('PATCH', `/users/${branch.data.id}`, 'superadmin', { unlock: true })).data.lockedUntil).toBeNull();
    expect((await login('ProfilPass123')).status).toBe(200);
  });

  it('uploads images/PDF, edits site teachers and attaches files to books', async () => {
    const upload = async (role: string, kind: string, bytes: Buffer, type: string) => {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(bytes)], { type }), 'x.bin');
      const response = await fetch(`${BASE}/uploads/${kind}`, { method: 'POST', headers: { authorization: `Bearer ${tokens[role]}` }, body: form });
      const text = await response.text();
      return { status: response.status, data: text ? JSON.parse(text) : null };
    };
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    const pdf = Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(64)]);

    expect((await upload('tablet', 'image', png, 'image/png')).status, 'tablet cannot upload').toBe(403);
    expect((await upload('superadmin', 'image', Buffer.from('<script>alert(1)</script>'.padEnd(64)), 'image/png')).status, 'not an image').toBe(400);
    expect((await upload('superadmin', 'image', pdf, 'image/png')).status, 'pdf is not an image').toBe(400);
    expect((await upload('superadmin', 'document', png, 'application/pdf')).status, 'png is not a document').toBe(400);
    const image = await upload('superadmin', 'image', png, 'image/png');
    expect(image.status).toBe(201);
    expect(image.data.url).toMatch(/^\/uploads\/[\w-]+\.png$/);
    const served = await fetch(`${BASE}${image.data.url}`);
    expect(served.status, 'uploaded file is served').toBe(200);
    expect(served.headers.get('content-type')).toContain('image/png');
    const doc = await upload('superadmin', 'document', pdf, 'application/pdf');
    expect(doc.status).toBe(201);

    // Sayt o'qituvchilari: ochiq o'qish, faqat superadmin tahrir qiladi
    const created = await call('POST', '/site/teachers', 'superadmin', { name: 'E2E Ustoz', subject: 'Fizika', imageUrl: image.data.url });
    expect(created.status).toBe(201);
    expect((await call('POST', '/site/teachers', 'manager', { name: 'E2E Ustoz 2' })).status).toBe(403);
    expect((await call('POST', '/site/teachers', 'superadmin', { name: 'E2E Ustoz 3', imageUrl: 'https://evil.example/x.png' })).status).toBe(400);
    expect((await call('GET', '/site/teachers')).data.some((t: { name: string }) => t.name === 'E2E Ustoz')).toBe(true);
    await call('PATCH', `/site/teachers/${created.data.id}`, 'superadmin', { isActive: false });
    expect((await call('GET', '/site/teachers')).data.some((t: { name: string }) => t.name === 'E2E Ustoz')).toBe(false);
    expect((await call('PATCH', '/site/info', 'manager', { phone: '1' })).status).toBe(403);
    expect((await call('PATCH', '/site/info', 'superadmin', { telegram: 'http://x' })).status).toBe(400);
    expect((await call('PATCH', '/site/info', 'superadmin', { phone: '+998 90 000 00 00' })).data.phone).toBe('+998 90 000 00 00');
    await call('PATCH', '/site/info', 'superadmin', { phone: '' });
    expect((await call('GET', '/site/info')).data.phone).toBeNull();
    expect((await call('DELETE', `/site/teachers/${created.data.id}`, 'superadmin')).status).toBe(200);
    expect((await fetch(`${BASE}${image.data.url}`)).status, 'file removed with the teacher').toBe(404);

    // Kitob: muqova va fayl
    const book = await call('POST', '/books', 'superadmin', { title: 'E2E rasmli kitob', coverImage: doc.data.url, fileUrl: doc.data.url });
    expect(book.status).toBe(201);
    expect(book.data).toMatchObject({ coverImage: doc.data.url, fileUrl: doc.data.url });
    expect((await call('POST', '/books', 'superadmin', { title: 'E2E rasmli kitob 2', coverImage: 'javascript:alert(1)' })).status).toBe(400);
    const cleared = await call('PATCH', `/books/${book.data.id}`, 'superadmin', { coverImage: '', fileUrl: '' });
    expect(cleared.data).toMatchObject({ coverImage: null, fileUrl: null });
    expect((await fetch(`${BASE}${doc.data.url}`)).status, 'replaced file removed').toBe(404);
  });

  it('attaches uploaded files to courses, avatars, receipts, logo and gallery', async () => {
    const upload = async (role: string, kind: string, bytes: Buffer) => {
      const form = new FormData();
      form.append('file', new Blob([new Uint8Array(bytes)]), 'x.bin');
      const response = await fetch(`${BASE}/uploads/${kind}`, { method: 'POST', headers: { authorization: `Bearer ${tokens[role]}` }, body: form });
      return { status: response.status, data: await response.json() };
    };
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
    const exists = async (url: string) => (await fetch(`${BASE}${url}`)).status === 200;
    const img = async () => (await upload('superadmin', 'image', png)).data.url as string;

    // Kurs rasmi
    const courseImage = await img();
    const course = await call('POST', '/courses', 'superadmin', {
      title: 'E2E kurs', slug: `e2e-kurs-${Date.now()}`, description: 'E2E tavsif', category: 'E2E', price: 1, durationWeeks: 1, imageUrl: courseImage,
    });
    expect(course.status).toBe(201);
    expect(course.data.imageUrl).toBe(courseImage);
    expect((await call('POST', '/courses', 'superadmin', { title: 'E2E kurs 2', slug: 'e2e-kurs-x', description: 'E2E tavsif', category: 'E2E', price: 1, durationWeeks: 1, imageUrl: 'http://evil/x.png' })).status).toBe(400);
    const swapped = await img();
    expect((await call('PATCH', `/courses/${course.data.id}`, 'superadmin', { imageUrl: swapped })).data.imageUrl).toBe(swapped);
    expect(await exists(courseImage), 'old course image removed').toBe(false);
    await db.query(`DELETE FROM courses WHERE id = $1`, [course.data.id]);

    // Xodim rasmi: o'zi va superadmin
    const mine = await img();
    expect((await call('PATCH', '/users/me/avatar', 'examiner', { avatarUrl: mine })).data.avatarUrl).toBe(mine);
    expect((await call('PATCH', '/users/me/avatar', 'examiner', { avatarUrl: 'x' })).status).toBe(400);
    expect((await call('PATCH', '/users/me/avatar', 'examiner', { avatarUrl: '' })).data.avatarUrl).toBeNull();
    expect(await exists(mine), 'removed avatar deleted').toBe(false);
    // Superadmin boshqa xodimning rasmini tahrirlash orqali qo'yadi va olib tashlaydi (PATCH /users/:id)
    const examinerId = Number((await db.query(`SELECT id FROM users WHERE email = $1`, [emailOf('examiner')])).rows[0].id);
    const staffPhoto = await img();
    expect((await call('PATCH', `/users/${examinerId}`, 'superadmin', { avatarUrl: staffPhoto })).data.avatarUrl).toBe(staffPhoto);
    expect((await call('PATCH', `/users/${examinerId}`, 'superadmin', { avatarUrl: '' })).data.avatarUrl).toBeNull();
    expect(await exists(staffPhoto), 'removed staff photo deleted').toBe(false);

    // Xarajat cheki
    const receipt = await img();
    const expense = await call('POST', '/finance/expenses', 'superadmin', { category: 'E2E çek', amount: 5, note: 'E2E çek uçun xarajat', receiptUrl: receipt });
    expect(expense.status).toBe(201);
    expect(expense.data.receiptUrl).toBe(receipt);
    expect((await call('DELETE', `/finance/expenses/${expense.data.id}`, 'superadmin')).status).toBe(200);
    expect(await exists(receipt), 'receipt removed with expense').toBe(false);

    // Logotip va galereya
    const logo = await img();
    expect((await call('PATCH', '/site/info', 'superadmin', { logoUrl: logo })).data.logoUrl).toBe(logo);
    expect((await call('GET', '/site/info')).data.logoUrl).toBe(logo);
    expect((await call('PATCH', '/site/info', 'superadmin', { logoUrl: '' })).data.logoUrl).toBeNull();
    expect(await exists(logo), 'old logo removed').toBe(false);
    const photo = await img();
    expect((await call('POST', '/site/gallery', 'manager', { imageUrl: photo })).status).toBe(403);
    const item = await call('POST', '/site/gallery', 'superadmin', { imageUrl: photo, caption: 'E2E' });
    expect(item.status).toBe(201);
    expect((await call('GET', '/site/gallery')).data.some((g: { id: number }) => g.id === item.data.id)).toBe(true);
    expect((await call('DELETE', `/site/gallery/${item.data.id}`, 'superadmin')).status).toBe(200);
    expect(await exists(photo), 'gallery photo removed').toBe(false);
  });

  it('runs the legal case flow (create, take, collection, resolve, bonus) and attachments', async () => {
    const [{ id: studentId }] = (await db.query(`INSERT INTO student_intakes (full_name, phone1, subjects, consent) VALUES ('E2E Qarzdor', '900000099', ARRAY['E2E Fan'], true) RETURNING id`)).rows;
    const body = { source: 'finance', category: 'debt', title: 'E2E qarz', description: 'x', studentId, studentName: 'E2E Qarzdor', groupName: 'E2E guruh', amount: 500000 };
    expect((await call('POST', '/legal/cases', 'yurist', body)).status, 'yurist cannot file').toBe(403);
    expect((await call('POST', '/legal/cases', 'branch', body)).status).toBe(403);
    const created = await call('POST', '/legal/cases', 'manager', body);
    expect(created.status).toBe(201);
    const id = created.data.id as string;
    expect(created.data).toMatchObject({ status: 'new', amount: 500000, collection: { stage: 'reminder', promises: [], contacts: [] } });
    expect((await call('POST', '/legal/cases', 'manager', body)).status, 'duplicate open case').toBe(409);
    expect((await call('GET', '/legal/cases', 'yurist')).data.some((c: { id: string }) => c.id === id)).toBe(true);
    expect((await call('GET', '/legal/cases', 'examiner')).status).toBe(403);
    expect((await call('POST', `/legal/cases/${id}/take`, 'manager')).status, 'manager cannot work cases').toBe(403);

    const taken = await call('POST', `/legal/cases/${id}/take`, 'yurist');
    expect(taken.data).toMatchObject({ status: 'in_progress', assigneeName: 'E2E yurist' });
    expect((await call('POST', `/legal/cases/${id}/notes`, 'yurist', { text: 'Qönğiroq qilindi' })).data.notes).toHaveLength(1);
    expect((await call('PATCH', `/legal/cases/${id}/stage`, 'yurist', { stage: 'notice' })).data.collection.stage).toBe('notice');
    expect((await call('PATCH', `/legal/cases/${id}/stage`, 'yurist', { stage: 'bogus' })).status).toBe(400);
    expect((await call('POST', `/legal/cases/${id}/contacts`, 'yurist', { channel: 'call', result: 'Ota-onasi bilan gaplashildi' })).data.collection.contacts).toHaveLength(1);
    const promised = await call('POST', `/legal/cases/${id}/promises`, 'yurist', { date: '2099-01-01', amount: 100000 });
    const promise = promised.data.collection.promises[0];
    expect(promise).toMatchObject({ amount: 100000, status: 'pending', date: '2099-01-01' });
    expect((await call('PATCH', `/legal/cases/${id}/promises/${promise.id}`, 'yurist', { status: 'kept' })).data.collection.promises[0].status).toBe('kept');

    expect((await call('POST', `/legal/cases/${id}/resolve`, 'yurist', { outcome: 'paid', recoveredAmount: 0 })).status).toBe(400);
    const resolved = await call('POST', `/legal/cases/${id}/resolve`, 'yurist', { outcome: 'plan', recoveredAmount: 1_000_000, note: 'Kelişildi' });
    expect(resolved.data).toMatchObject({ status: 'resolved', recoveredAmount: 1_000_000, bonus: 50_000, outcome: 'plan' });
    expect(resolved.data.notes.some((n: { text: string }) => n.text.startsWith('Hal qilindi'))).toBe(true);
    expect((await call('POST', `/legal/cases/${id}/bonus-paid`, 'yurist')).status, 'only superadmin pays bonus').toBe(403);
    expect((await call('POST', `/legal/cases/${id}/bonus-paid`, 'superadmin')).data.bonusPaidAt).not.toBeNull();
    expect((await call('POST', `/legal/cases/${id}/reopen`, 'yurist')).status, 'paid bonus cannot reopen').toBe(400);

    // Hujjat biriktirish
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(Buffer.concat([Buffer.from('%PDF-1.4 '), Buffer.alloc(64)]))]), 'x.pdf');
    const uploaded = await (await fetch(`${BASE}/uploads/document`, { method: 'POST', headers: { authorization: `Bearer ${tokens.yurist}` }, body: form })).json();
    const attached = await call('POST', `/legal/cases/${id}/attachments`, 'yurist', { url: uploaded.url, name: 'Şartnoma.pdf' });
    expect(attached.data.attachments).toHaveLength(1);
    expect((await call('POST', `/legal/cases/${id}/attachments`, 'yurist', { url: 'http://x/y.pdf' })).status).toBe(400);
    expect((await fetch(`${BASE}${uploaded.url}`)).status).toBe(200);
    await call('DELETE', `/legal/cases/${id}/attachments/${attached.data.attachments[0].id}`, 'yurist');
    expect((await fetch(`${BASE}${uploaded.url}`)).status, 'attachment file removed').toBe(404);

    // Qaytadan ochiq shikoyat bo'lmagani uchun yangisini yuborish mumkin; muvaffaqiyatsiz holat
    const second = await call('POST', '/legal/cases', 'superadmin', { ...body, title: 'E2E qarz 2' });
    expect(second.status).toBe(201);
    expect((await call('POST', `/legal/cases/${second.data.id}/fail`, 'yurist', { reason: 'x' })).status).toBe(400);
    expect((await call('POST', `/legal/cases/${second.data.id}/fail`, 'yurist', { reason: 'Telefon öçiq' })).data).toMatchObject({ status: 'failed', bonus: 0 });
    await db.query(`DELETE FROM student_intakes WHERE id = $1`, [studentId]);
  });

  it('runs the events flow (roles, slots, attendance, appeals, KPI source)', async () => {
    const hash = await bcrypt.hash(PASSWORD, 10);
    const insert = async (n: number) => (await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id) VALUES ($1, $2, $3, 'teacher', $4) RETURNING id`,
      [`E2E ustoz ${n}`, `e2e-teacher${n}@test.local`, hash, filialId],
    )).rows[0].id as number;
    const t1 = await insert(1);
    const t2 = await insert(2);
    for (const n of [1, 2]) {
      const login = await call('POST', '/auth/login', undefined, { email: `e2e-teacher${n}@test.local`, password: PASSWORD });
      expect(login.status).toBe(200);
      tokens[`teacher${n}`] = login.data.accessToken;
    }
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
    const roles = [{ name: 'Boşlovçi', kpi: 8, slots: 1 }, { name: 'Hakam', kpi: 6, slots: 2 }];
    expect((await call('POST', '/events', 'teacher1', { title: 'E2E tadbir', date: day(3), roles })).status, 'teacher cannot create').toBe(403);
    expect((await call('POST', '/events', 'manager', { title: 'E2E ötgan', date: '2020-01-01', roles })).status).toBe(400);
    expect((await call('POST', '/events', 'manager', { title: 'E2E takror', date: day(3), roles: [roles[0], roles[0]] })).status).toBe(400);
    const created = await call('POST', '/events', 'manager', { title: 'E2E tadbir', description: 'x', date: day(3), time: '10:00', place: 'Zal', roles });
    expect(created.status).toBe(201);
    const event = created.data;
    const [host, judge] = event.roles;
    expect(event).toMatchObject({ status: 'active', time: '10:00', createdBy: 'E2E manager' });

    expect((await call('POST', `/events/${event.id}/roles/${host.id}/take`, 'manager')).status, 'only teachers take roles').toBe(403);
    const taken = await call('POST', `/events/${event.id}/roles/${host.id}/take`, 'teacher1');
    expect(taken.data.roles[0].assignments[0]).toMatchObject({ teacherId: t1, attended: true });
    expect((await call('POST', `/events/${event.id}/roles/${judge.id}/take`, 'teacher1')).status, 'one role per event').toBe(400);
    expect((await call('POST', `/events/${event.id}/roles/${host.id}/take`, 'teacher2')).status, 'slot is taken').toBe(400);
    expect((await call('POST', `/events/${event.id}/roles/${judge.id}/take`, 'teacher2')).status).toBe(201);

    // Davomat va apellyatsiya
    expect((await call('PATCH', `/events/${event.id}/attendance`, 'manager', { roleId: Number(host.id), teacherId: t1, attended: false })).data.roles[0].assignments[0].attended).toBe(false);
    expect((await call('POST', `/events/${event.id}/appeals`, 'teacher2', { kind: 'attendance', reason: 'Men kelganman, belgilanmagan' })).status, 'teacher2 was marked present').toBe(400);
    expect((await call('POST', `/events/${event.id}/appeals`, 'teacher1', { kind: 'attendance', reason: 'qisqa' })).status).toBe(400);
    const appeal = await call('POST', `/events/${event.id}/appeals`, 'teacher1', { kind: 'attendance', reason: 'Men qatnaşganman, kelmadi deb belgilangan' });
    expect(appeal.status).toBe(201);
    expect((await call('POST', `/events/${event.id}/appeals`, 'teacher1', { kind: 'other', reason: 'Yana bir nomuvofiqlik haqida' })).status, 'one pending appeal').toBe(409);
    expect((await call('GET', '/events', 'teacher2')).data.appeals, 'teachers see only their own appeals').toHaveLength(0);
    expect((await call('GET', '/events', 'manager')).data.appeals.length).toBeGreaterThan(0);
    expect((await call('POST', `/events/appeals/${appeal.data.id}/resolve`, 'manager', { decision: 'rejected' })).status, 'rejection needs a reason').toBe(400);
    expect((await call('POST', `/events/appeals/${appeal.data.id}/resolve`, 'teacher1', { decision: 'accepted' })).status).toBe(403);
    const accepted = await call('POST', `/events/appeals/${appeal.data.id}/resolve`, 'manager', { decision: 'accepted', response: 'Tiklandi' });
    expect(accepted.data).toMatchObject({ status: 'accepted', resolvedBy: 'E2E manager' });
    const after = (await call('GET', '/events', 'manager')).data.events.find((e: { id: string }) => e.id === event.id);
    expect(after.roles[0].assignments[0]).toMatchObject({ attended: true });
    expect(after.roles[0].assignments[0].restoredAt).not.toBeNull();
    expect((await call('POST', `/events/appeals/${appeal.data.id}/resolve`, 'manager', { decision: 'accepted' })).status, 'already resolved').toBe(400);

    // Yakunlash va bekor qilish
    expect((await call('POST', `/events/${event.id}/release`, 'teacher2')).status).toBe(201);
    const completed = await call('POST', `/events/${event.id}/complete`, 'manager');
    expect(completed.data).toMatchObject({ status: 'completed' });
    expect(completed.data.completedAt).not.toBeNull();
    expect((await call('POST', `/events/${event.id}/complete`, 'manager')).status).toBe(400);
    expect((await call('POST', `/events/${event.id}/release`, 'teacher1')).status, 'completed event is locked').toBe(400);
    const spare = await call('POST', '/events', 'superadmin', { title: 'E2E bekor', date: day(1), roles });
    expect((await call('POST', `/events/${spare.data.id}/cancel`, 'superadmin')).data.status).toBe('cancelled');
    expect((await call('POST', `/events/${spare.data.id}/roles/${spare.data.roles[0].id}/take`, 'teacher2')).status).toBe(400);
    void t2;
  });

  it('stores teacher results, flags them and warns the teacher', async () => {
    const body = { studentName: 'E2E Natija Talaba', groupName: 'E2E guruh', typeId: 'ielts', score: '6.5', organization: 'British Council', certificateNo: 'E2E-CERT-1', examDate: '2026-01-10', note: '', fileUrl: '/uploads/e2e-sertifikat.png', fileName: 'sertifikat.png' };
    expect((await call('POST', '/teacher-results', 'manager', body)).status, 'only teachers add results').toBe(403);
    expect((await call('POST', '/teacher-results', 'teacher1', { ...body, fileUrl: '' })).status, 'file is required').toBe(400);
    expect((await call('POST', '/teacher-results', 'teacher1', { ...body, examDate: '2999-01-01' })).status, 'no future date').toBe(400);
    const created = await call('POST', '/teacher-results', 'teacher1', body);
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ studentName: 'E2E Natija Talaba', typeId: 'ielts', kpi: 14, flag: null, file: { url: '/uploads/e2e-sertifikat.png' } });
    expect((await call('POST', '/teacher-results', 'teacher2', { ...body, studentName: 'E2E Boşqa', examDate: '2026-01-11' })).status, 'same certificate number').toBe(409);

    const own = (await call('GET', '/teacher-results', 'teacher1')).data;
    expect(own.results.some((r: { id: string }) => r.id === created.data.id)).toBe(true);
    expect((await call('GET', '/teacher-results', 'teacher2')).data.results.some((r: { id: string }) => r.id === created.data.id), 'teachers see only their own').toBe(false);
    expect((await call('GET', '/teacher-results', 'manager')).data.results.some((r: { id: string }) => r.id === created.data.id)).toBe(true);

    expect((await call('POST', `/teacher-results/${created.data.id}/flag`, 'teacher1', { reason: 'Soxta sertifikat' })).status).toBe(403);
    expect((await call('POST', `/teacher-results/${created.data.id}/flag`, 'manager', { reason: 'xx' })).status).toBe(400);
    const flagged = await call('POST', `/teacher-results/${created.data.id}/flag`, 'manager', { reason: 'Sertifikat raqami mos kelmadi' });
    expect(flagged.status).toBe(201);
    expect(flagged.data.flag).toMatchObject({ reason: 'Sertifikat raqami mos kelmadi', by: 'E2E manager' });
    expect((await call('POST', `/teacher-results/${created.data.id}/flag`, 'manager', { reason: 'Yana belgilaş' })).status).toBe(409);

    const after = (await call('GET', '/teacher-results', 'teacher1')).data;
    const warning = after.warnings.find((w: { resultId: string }) => w.resultId === created.data.id);
    expect(warning).toMatchObject({ read: false });
    expect(warning.message).toContain('14 KPI bekor qilindi');
    expect((await call('POST', '/teacher-results/warnings/read', 'teacher1')).status).toBe(201);
    expect((await call('GET', '/teacher-results', 'teacher1')).data.warnings.every((w: { read: boolean }) => w.read)).toBe(true);
  });

  it('runs the bookflow: branch request → warehouse ships → branch receives, stock from movements', async () => {
    const book = await call('POST', '/books', 'manager', { title: 'E2E oqim kitobi', price: 25000 });
    const bid: string = String(book.data.id);
    const state = async (role: string) => (await call('GET', '/bookflow/state', role)).data;

    expect((await call('GET', '/bookflow/state', 'examiner')).status).toBe(403);
    // Filial kaliti test xodimining haqiqiy filialidan olinadi (masalan, 'urganch-filiali').
    const ownBranch = (await state('branch')).branches[0] as { id: string; name: string };
    expect(ownBranch, 'branch user sees its own filial').toBeTruthy();
    const BR = ownBranch.id;
    expect((await call('POST', '/bookflow/requests', 'warehouse', { branchId: BR, lines: [{ bookId: bid, quantity: 5 }] })).status, 'warehouse cannot request').toBe(403);
    expect((await call('POST', '/bookflow/requests', 'branch', { branchId: 'boshqa-filial', lines: [{ bookId: bid, quantity: 5 }] })).status, 'only own branch').toBe(403);
    expect((await call('POST', '/bookflow/requests', 'branch', { branchId: BR, lines: [] })).status).toBe(400);
    const req = await call('POST', '/bookflow/requests', 'branch', { branchId: BR, lines: [{ bookId: bid, quantity: 5 }, { bookId: bid, quantity: 3 }], note: 'E2E sörov' });
    expect(req.status).toBe(201);
    const requestId: string = req.data.id;
    const mine = (await state('branch')).requests.find((r: { id: string }) => r.id === requestId);
    expect(mine).toMatchObject({ branchId: BR, cancelled: false, lines: [{ bookId: bid, quantity: 8 }] });
    expect(mine.number).toMatch(/^SO-\d{4}-\d{4}$/);

    // Omborda kitob yo'q → yuborib bo'lmaydi; inventarizatsiyadan keyin mumkin
    const due = '2099-01-31';
    expect((await call('POST', `/bookflow/requests/${requestId}/ship`, 'warehouse', { lines: [{ bookId: bid, quantity: 4 }], dueDate: due })).status, 'no stock').toBe(400);
    expect((await call('POST', '/bookflow/stock/adjust', 'branch', { locationId: 'warehouse', bookId: bid, quantity: 6 })).status).toBe(403);
    expect((await call('POST', '/bookflow/stock/adjust', 'warehouse', { locationId: 'warehouse', bookId: bid, quantity: 6, note: 'E2E boşlanğiç' })).status).toBe(200);
    expect((await call('POST', '/bookflow/stock/adjust', 'warehouse', { locationId: 'warehouse', bookId: bid, quantity: 6 })).status, 'unchanged').toBe(400);
    expect((await call('POST', `/bookflow/requests/${requestId}/ship`, 'warehouse', { lines: [{ bookId: bid, quantity: 9 }], dueDate: due })).status, 'more than requested').toBe(400);
    const shipped = await call('POST', `/bookflow/requests/${requestId}/ship`, 'warehouse', { lines: [{ bookId: bid, quantity: 4 }], dueDate: due });
    expect(shipped.status).toBe(201);
    expect((await call('POST', `/bookflow/requests/${requestId}/cancel`, 'branch')).status, 'shipped request cannot be cancelled').toBe(409);
    let wh = await state('warehouse');
    expect(wh.stock.warehouse[bid]).toBe(2);
    expect(wh.shipments.find((x: { id: string }) => x.id === shipped.data.id)).toMatchObject({ dueDate: due, receivedAt: null, lines: [{ bookId: bid, quantity: 4, unitPrice: 25000 }] });
    expect((await call('POST', `/bookflow/requests/${requestId}/ship`, 'warehouse', { lines: [{ bookId: bid, quantity: 5 }], dueDate: due })).status, 'only 4 left to ship').toBe(400);

    // Filial qabul qiladi; qoldiq filialga o'tadi
    expect((await call('POST', `/bookflow/shipments/${shipped.data.id}/receive`, 'warehouse')).status).toBe(403);
    expect((await call('POST', `/bookflow/shipments/${shipped.data.id}/receive`, 'branch')).status).toBe(200);
    expect((await call('POST', `/bookflow/shipments/${shipped.data.id}/receive`, 'branch')).status, 'already received').toBe(409);
    const branchState = await state('branch');
    expect(branchState.stock[BR][bid]).toBe(4);
    expect(branchState.stock.warehouse, 'branch does not see warehouse stock').toBeUndefined();

    // O'quvchiga berish
    expect((await call('POST', '/bookflow/hand-out', 'branch', { branchId: BR, bookId: bid, quantity: 9, studentName: 'E2E talaba' })).status, 'more than in stock').toBe(400);
    expect((await call('POST', '/bookflow/hand-out', 'branch', { branchId: BR, bookId: bid, quantity: 1, studentName: 'E2E talaba', note: 'E2E talaba' })).status).toBe(200);
    expect((await state('branch')).stock[BR][bid]).toBe(3);

    // To'lov belgisi va muddat
    const payment = { branchId: BR, amount: 100000 };
    expect((await call('POST', '/bookflow/payments', 'branch', payment)).status).toBe(403);
    expect((await call('POST', '/bookflow/payments', 'warehouse', payment)).status).toBe(201);
    wh = await state('warehouse');
    expect(wh.shipments.find((x: { id: string }) => x.id === shipped.data.id).paidAt).not.toBeNull();
    expect((await call('PUT', '/bookflow/payment-term', 'warehouse', { days: 500 })).status).toBe(400);
    expect((await call('PUT', '/bookflow/payment-term', 'warehouse', { days: 21 })).status).toBe(200);
    expect((await state('warehouse')).paymentTermDays).toBe(21);
    await call('PUT', '/bookflow/payment-term', 'warehouse', { days: 14 });

    // Tipografiya buyurtmasi: bosqichlar va omborga qabul
    const po = await call('POST', '/bookflow/print-orders', 'warehouse', { lines: [{ bookId: bid, quantity: 10 }], requestIds: [Number(requestId)], note: 'E2E bosma' });
    expect(po.status).toBe(201);
    expect((await call('POST', `/bookflow/print-orders/${po.data.id}/receive`, 'warehouse')).status, 'not delivered yet').toBe(409);
    expect((await call('GET', '/bookflow/print-orders', 'branch')).status, 'branch cannot see print orders').toBe(403);
    const forPublisher = await call('GET', '/bookflow/print-orders', 'publisher');
    expect(forPublisher.status).toBe(200);
    expect(forPublisher.data.find((o: { id: string }) => o.id === po.data.id)).toMatchObject({ status: 'new', lines: [{ title: 'E2E oqim kitobi', quantity: 10 }], forBranches: [ownBranch.name] });
    for (let i = 0; i < 4; i++) expect((await call('POST', `/bookflow/print-orders/${po.data.id}/advance`, 'publisher')).status).toBe(200);
    expect((await call('POST', `/bookflow/print-orders/${po.data.id}/advance`, 'publisher')).status, 'already delivered').toBe(409);
    expect((await call('POST', `/bookflow/print-orders/${po.data.id}/receive`, 'warehouse')).status).toBe(200);
    expect((await call('POST', `/bookflow/print-orders/${po.data.id}/receive`, 'warehouse')).status, 'received once').toBe(409);
    wh = await state('warehouse');
    expect(wh.stock.warehouse[bid]).toBe(12);
    expect(wh.requests.find((r: { id: string }) => r.id === requestId).printOrderIds).toContain(po.data.id);
    expect(wh.movements.filter((m: { bookId: string }) => m.bookId === bid).map((m: { kind: string }) => m.kind)).toEqual(expect.arrayContaining(['adjust', 'shipment_out', 'shipment_in', 'handed_out', 'print_in']));

    // Bekor qilish: yuborilmagan so'rov
    const second = await call('POST', '/bookflow/requests', 'branch', { branchId: BR, lines: [{ bookId: bid, quantity: 1 }] });
    expect((await call('POST', `/bookflow/requests/${second.data.id}/cancel`, 'branch')).status).toBe(200);
    expect((await call('POST', `/bookflow/requests/${second.data.id}/cancel`, 'branch')).status).toBe(409);
    expect((await call('POST', `/bookflow/requests/${second.data.id}/ship`, 'warehouse', { lines: [{ bookId: bid, quantity: 1 }], dueDate: due })).status, 'cancelled request').toBe(404);
  });

  it('keeps teacher ↔ staff conversations on the server (visibility per role, unread, appeals)', async () => {
    const threadsOf = async (role: string) => (await call('GET', '/messages', role)).data.threads as { id: string; kind: string; status: string; refId: string | null; messages: { side: string; text: string }[]; teacherSeenAt: string; staffSeenAt: string }[];
    expect((await call('GET', '/messages', 'examiner')).status).toBe(403);
    expect((await call('POST', '/messages/threads', 'manager', { kind: 'general', subject: 'E2E mavzu', text: 'Salom, savol bor' })).status, 'only teachers open threads').toBe(403);
    expect((await call('POST', '/messages/threads', 'teacher1', { kind: 'appeal', subject: 'E2E mavzu', text: 'Salom, savol bor' })).status, 'appeals are system-made').toBe(400);
    expect((await call('POST', '/messages/threads', 'teacher1', { kind: 'general', subject: 'E2E', text: 'x' })).status).toBe(400);

    const general = await call('POST', '/messages/threads', 'teacher1', { kind: 'general', subject: 'E2E umumiy savol', text: 'Jadvalni özgartirsam böladimi?' });
    const legal = await call('POST', '/messages/threads', 'teacher1', { kind: 'legal', subject: 'E2E yuridik savol', text: 'Şartnoma nusxasi kerak edi.' });
    expect(general.status).toBe(201);
    expect(general.data).toMatchObject({ kind: 'general', status: 'open', messages: [{ side: 'teacher' }] });

    // Ko'rinish: o'qituvchi faqat o'zinikini, menejer umumiy+apellyatsiya, yurist yuridik, admin hammasini
    const ids = async (role: string) => (await threadsOf(role)).map((t) => t.id);
    expect(await ids('teacher1')).toEqual(expect.arrayContaining([general.data.id, legal.data.id]));
    expect(await ids('teacher2')).not.toContain(general.data.id);
    expect(await ids('manager')).toContain(general.data.id);
    expect(await ids('manager')).not.toContain(legal.data.id);
    expect(await ids('yurist')).toContain(legal.data.id);
    expect(await ids('yurist')).not.toContain(general.data.id);
    expect(await ids('superadmin')).toEqual(expect.arrayContaining([general.data.id, legal.data.id]));
    expect((await call('POST', `/messages/threads/${legal.data.id}/posts`, 'manager', { text: 'Men yozmoqçiman' })).status, 'manager cannot see legal').toBe(404);
    expect((await call('POST', `/messages/threads/${general.data.id}/posts`, 'teacher2', { text: 'Boşqaning suhbati' })).status).toBe(404);

    // Javob, o'qilmaganlik va yopish
    const unreadForTeacher = async () => { const t = (await threadsOf('teacher1')).find((x) => x.id === general.data.id)!; return t.messages.filter((m) => m.side === 'staff' && (m as unknown as { at: string }).at > t.teacherSeenAt).length; };
    expect(await unreadForTeacher()).toBe(0);
    expect((await call('POST', `/messages/threads/${general.data.id}/posts`, 'manager', { text: 'Ruxsat berildi.' })).data.messages).toHaveLength(2);
    expect(await unreadForTeacher()).toBe(1);
    expect((await call('POST', `/messages/threads/${general.data.id}/seen`, 'teacher1')).status).toBe(200);
    expect(await unreadForTeacher()).toBe(0);
    expect((await call('POST', `/messages/threads/${general.data.id}/status`, 'teacher1', { status: 'closed' })).status, 'teachers cannot close').toBe(403);
    expect((await call('POST', `/messages/threads/${general.data.id}/status`, 'manager', { status: 'closed' })).data.status).toBe('closed');
    expect((await call('POST', `/messages/threads/${general.data.id}/posts`, 'teacher1', { text: 'Rahmat!' })).data.status, 'reply reopens').toBe('open');
    expect((await call('POST', `/messages/threads/${general.data.id}/posts`, 'teacher1', { text: '' })).status).toBe(400);

    // Apellyatsiya: berilganda suhbat ochiladi, ko'rib chiqilganda yopiladi
    const day = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    const event = await call('POST', '/events', 'manager', { title: 'E2E apellyatsiya tadbiri', date: day, roles: [{ name: 'Mezbon', kpi: 5, slots: 2 }] });
    const role = event.data.roles[0];
    await call('POST', `/events/${event.data.id}/roles/${role.id}/take`, 'teacher1');
    const teacherId = (await call('GET', '/events', 'teacher1')).data.events.find((e: { id: string }) => e.id === event.data.id).roles[0].assignments[0].teacherId;
    await call('PATCH', `/events/${event.data.id}/attendance`, 'manager', { roleId: Number(role.id), teacherId, attended: false });
    const appeal = await call('POST', `/events/${event.data.id}/appeals`, 'teacher1', { kind: 'attendance', reason: 'Men qatnaşganman, xato belgilangan' });
    expect(appeal.status).toBe(201);
    const appealThread = (await threadsOf('manager')).find((t) => t.refId === String(appeal.data.id) && t.kind === 'appeal');
    expect(appealThread, 'appeal opens a thread').toBeTruthy();
    expect(appealThread!.messages[0]).toMatchObject({ side: 'teacher', text: 'Men qatnaşganman, xato belgilangan' });
    expect((await threadsOf('yurist')).some((t) => t.id === appealThread!.id), 'yurist does not see appeals').toBe(false);
    await call('POST', `/events/appeals/${appeal.data.id}/resolve`, 'manager', { decision: 'accepted', response: 'Tiklandi' });
    const closed = (await threadsOf('teacher1')).find((t) => t.id === appealThread!.id)!;
    expect(closed.status).toBe('closed');
    expect(closed.messages[1]).toMatchObject({ side: 'staff', text: 'Apellyatsiya qabul qilindi. Tiklandi' });
  });

  it('measures manager student retention, lets superadmin award KPI at 90%+ and cancels the month KPI below it', async () => {
    // Alohida menejer: boshqa testlar yaratgan guruhlar natijaga aralashmasin.
    const managerId = Number((await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id) VALUES ('E2E Saqlash menejer', 'e2e-retention@test.local', $1, 'manager', $2) RETURNING id`,
      [await bcrypt.hash(PASSWORD, 10), filialId],
    )).rows[0].id);
    const login = await call('POST', '/auth/login', undefined, { email: 'e2e-retention@test.local', password: PASSWORD });
    expect(login.status).toBe(200);
    tokens.retmgr = login.data.accessToken;
    const group = (await db.query(
      `INSERT INTO groups (name, subject, level, monthly_fee, filial_id, manager_user_id) VALUES ('E2E Saqlash', 'E2E Fan', 1, 100000, $1, $2) RETURNING id`,
      [filialId, managerId],
    )).rows[0].id as number;
    const student = async (n: number, joined = '2026-11-05') => {
      const id: string = (await db.query(`INSERT INTO student_intakes (full_name, phone1, subjects, consent) VALUES ($1, '901112233', ARRAY['E2E Fan'], true) RETURNING id`, [`E2E Saq ${n}`])).rows[0].id;
      await db.query('INSERT INTO group_members (group_id, student_id, joined_at) VALUES ($1, $2, $3)', [group, id, joined]);
      return id;
    };
    const pay = (id: string, amount: number) => db.query(`INSERT INTO payments (student_id, group_id, amount, paid_at, filial_id) VALUES ($1, $2, $3, CURRENT_DATE, $4)`, [id, group, amount, filialId]);
    const s1 = await student(1); await pay(s1, 200000); // 2 oylik to'langan
    const s2 = await student(2); await pay(s2, 200000);
    const s3 = await student(3); await pay(s3, 100000); // faqat 1 oy: to'lamagan
    const s4 = await student(4); // ketadi
    const s5 = await student(5); // boshqa guruhga o'tadi: hisobga kirmaydi
    const s6 = await student(6); await pay(s6, 200000);
    await student(7, '2026-12-10'); // oy ichida qo'shilgan: bu oy hisobga kirmaydi
    for (const [id, reason] of [[s4, 'price'], [s5, 'moved_group']] as const) {
      await db.query('DELETE FROM group_members WHERE group_id = $1 AND student_id = $2', [group, id]);
      await db.query('INSERT INTO group_departures (group_id, student_id, reason) VALUES ($1, $2, $3)', [group, id, reason]);
    }
    const period = (await db.query(`SELECT to_char(now() AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM') AS p`)).rows[0].p as string;

    const mine = await call('GET', `/retention?period=${period}`, 'retmgr');
    expect(mine.status).toBe(200);
    const own = mine.data.managers[0];
    expect(own).toMatchObject({ managerId, total: 5, left: 1, unpaid: 1, retained: 3, percent: 60, passed: false, provisional: true, cancelled: false, threshold: 90 });
    const statusOf = (name: string) => mine.data.students.find((s: { fullName: string }) => s.fullName === name)?.status;
    expect([statusOf('E2E Saq 1'), statusOf('E2E Saq 3'), statusOf('E2E Saq 4'), statusOf('E2E Saq 5'), statusOf('E2E Saq 7')]).toEqual(['retained', 'unpaid', 'left', undefined, undefined]);

    // Shart bajarilmagan: KPI belgilab bo'lmaydi; menejer o'zi belgilay olmaydi
    expect((await call('POST', '/retention/award', 'superadmin', { userId: managerId, period, amount: 500000 })).status).toBe(403);
    expect((await call('POST', '/retention/award', 'retmgr', { userId: managerId, period, amount: 500000 })).status).toBe(403);
    expect((await call('GET', '/retention', 'examiner')).status).toBe(403);

    // To'lamagan o'quvchi to'laydi, ketgan yozuv olib tashlanadi: 4/4 = 100%
    await pay(s3, 100000);
    await db.query('DELETE FROM group_departures WHERE group_id = $1 AND student_id = $2', [group, s4]);
    await db.query('INSERT INTO group_members (group_id, student_id, joined_at) VALUES ($1, $2, $3)', [group, s4, '2026-11-05']);
    await pay(s4, 200000);
    const full = await call('GET', `/retention?period=${period}`, 'superadmin');
    expect(full.status).toBe(200);
    expect(full.data.managers.find((m: { managerId: number }) => m.managerId === managerId)).toMatchObject({ total: 5, retained: 5, percent: 100, passed: true });
    const award = await call('POST', '/retention/award', 'superadmin', { userId: managerId, period, amount: 500000 });
    expect(award.status).toBe(201);
    const afterAward = (await call('GET', `/kpi?period=${period}`, 'superadmin')).data.employees.find((e: { id: number }) => e.id === managerId);
    expect(afterAward.kpiAmount).toBe(500000);
    expect((await call('POST', '/retention/award', 'superadmin', { userId: managerId, period, amount: 0 })).data.awardAmount).toBeNull();

    // Yopilgan oy, shart bajarilmagan: menejerning shu oydagi KPI'si bekor
    await db.query(
      `INSERT INTO retention_results (period, manager_user_id, total, left_count, unpaid_count, retained_count, percent, passed, closed) VALUES ('2027-03', $1, 10, 2, 1, 7, 70.0, false, true)`,
      [managerId],
    );
    await db.query(`INSERT INTO kpi_entries (user_id, rule_key, amount, period, ref_type, ref_id, label) VALUES ($1, 'task', 150000, '2027-03', 'e2e', $2, 'E2E')`, [managerId, `e2e-${managerId}`]);
    const cancelled = (await call('GET', '/kpi?period=2027-03', 'superadmin')).data.employees.find((e: { id: number }) => e.id === managerId);
    expect(cancelled).toMatchObject({ cancelled: true, kpiAmount: 0, cancelledAmount: 150000 });
    const ownMonths = (await call('GET', '/kpi/me', 'retmgr')).data.months as { period: string; cancelled: boolean; kpiAmount: number }[];
    expect(ownMonths.find((m) => m.period === '2027-03')).toMatchObject({ cancelled: true, kpiAmount: 0 });
  });

  it('hides the author of anonymous tickets from department staff but not from the author and superadmin', async () => {
    const managerId = Number((await db.query(`SELECT id FROM users WHERE email = $1`, [emailOf('manager')])).rows[0].id);
    // Faqat Rahbariyat, HR va Yurist bo'limlarida anonim yuborish mumkin.
    expect((await call('POST', '/tickets', 'manager', { department: 'finance', subject: 'E2E anonim', text: 'E2E matn 12345', anonymous: true })).status).toBe(400);

    const created = await call('POST', '/tickets', 'manager', { department: 'legal', subject: 'E2E anonim murojaat', text: 'E2E maxfiy shikoyat matni', anonymous: true });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ isAnonymous: true, authorId: managerId });
    const id = created.data.id as number;
    const find = (list: { id: number }[]) => list.find((row) => row.id === id) as Record<string, any> | undefined;

    // Bo'lim xodimi (yurist) muallifni ko'rmaydi: ism, rol, filial va yozuvlardagi iz yashirin.
    const legal = find((await call('GET', '/tickets', 'yurist')).data.inbox);
    expect(legal).toMatchObject({ isAnonymous: true, authorId: 0, authorName: 'Anonim xodim', authorRole: null, filialId: null, filialName: null });
    expect(legal!.posts[0]).toMatchObject({ authorId: 0, authorName: 'Anonim xodim', authorRole: null });
    expect(JSON.stringify(legal)).not.toContain('E2E manager');

    // Superadmin va muallifning o'zi asl muallifni ko'radi.
    expect(find((await call('GET', '/tickets', 'superadmin')).data.inbox)).toMatchObject({ authorId: managerId, authorName: 'E2E manager' });
    expect(find((await call('GET', '/tickets', 'manager')).data.mine)).toMatchObject({ authorId: managerId, authorName: 'E2E manager' });

    // Yurist javob yozadi, muallif javobni o'z ro'yxatida ko'radi va yozishni davom ettira oladi (javob yurist nomi bilan).
    const reply = await call('POST', `/tickets/${id}/posts`, 'yurist', { text: 'E2E javob matni' });
    expect(reply.status).toBe(201);
    expect(reply.data.authorName).toBe('Anonim xodim');
    const followUp = await call('POST', `/tickets/${id}/posts`, 'manager', { text: 'E2E davomi' });
    expect(followUp.status).toBe(201);
    expect(followUp.data.posts.map((post: { text: string }) => post.text)).toContain('E2E javob matni');

    // Yo'naltirishda muallifni topib bo'lmaydi: muallifga yo'naltirish xato bermaydi (aks holda xodimlarni sinab topish mumkin).
    expect((await call('POST', `/tickets/${id}/assign`, 'yurist', { assigneeId: managerId })).status).toBe(201);
    const examinerId = Number((await db.query(`SELECT id FROM users WHERE email = $1`, [emailOf('examiner')])).rows[0].id);
    const assigned = await call('POST', `/tickets/${id}/assign`, 'yurist', { assigneeId: examinerId });
    expect(assigned.status).toBe(201);
    // Mas'ul etib tayinlangan xodim ham muallifni ko'rmaydi.
    expect(find((await call('GET', '/tickets', 'examiner')).data.inbox)).toMatchObject({ authorId: 0, authorName: 'Anonim xodim', authorRole: null });

    // Bildirishnomalarda muallif ismi yo'q.
    const notified = await db.query(`SELECT body FROM user_notifications WHERE kind = 'ticket' AND title LIKE '%E2E anonim murojaat%'`);
    expect(notified.rows.some((row) => String(row.body).includes('E2E manager'))).toBe(false);

    // Anonim bo'lmagan murojaatda muallif ko'rinadi.
    const open = await call('POST', '/tickets', 'manager', { department: 'legal', subject: 'E2E ochiq murojaat', text: 'E2E ochiq matn 123' });
    expect(open.status).toBe(201);
    const openRow = (await call('GET', '/tickets', 'yurist')).data.inbox.find((row: { id: number }) => row.id === open.data.id);
    expect(openRow).toMatchObject({ isAnonymous: false, authorName: 'E2E manager' });
  });

  it('lends interest-free credit by score: request, approval, payout, salary deduction and cancellation', async () => {
    // Dedicated employee: 2 years tenure, 3 000 000 salary → score 55 (only tenure has data besides KPI) → limit 4 950 000.
    const userId = Number((await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id, monthly_salary, created_at)
       VALUES ('E2E Kredit xodim', 'e2e-credit@test.local', $1, 'teacher', $2, 3000000, now() - interval '2 years') RETURNING id`,
      [await bcrypt.hash(PASSWORD, 10), filialId],
    )).rows[0].id);
    const login = await call('POST', '/auth/login', undefined, { email: 'e2e-credit@test.local', password: PASSWORD });
    expect(login.status).toBe(200);
    tokens.credit = login.data.accessToken;

    const mine = await call('GET', '/credits/me', 'credit');
    expect(mine.status).toBe(200);
    expect(mine.data.profile).toMatchObject({ eligible: true, score: 55, limit: 4_950_000, basis: 3_000_000 });

    // Yangi xodim, nashriyot va yurist kredit olmaydi.
    const fresh = await call('GET', '/credits/me', 'manager');
    expect(fresh.data.profile.eligible).toBe(false);
    expect(fresh.data.profile.reasons.join(' ')).toContain('Kamida 3 oy');
    for (const role of ['publisher', 'yurist']) {
      const blocked = await call('GET', '/credits/me', role);
      expect(blocked.data.profile.eligible, role).toBe(false);
      expect(blocked.data.profile.reasons.join(' '), role).toContain('kredit berilmaydi');
    }

    // Limit, muddat va oylik ushlanma chegaralari.
    expect((await call('POST', '/credits/requests', 'credit', { amount: 5_000_000, months: 6 })).status).toBe(400);
    expect((await call('POST', '/credits/requests', 'credit', { amount: 1_000_000, months: 7 })).status).toBe(400);
    expect((await call('POST', '/credits/requests', 'credit', { amount: 4_000_000, months: 1 })).status, 'installment above half of salary').toBe(400);
    const created = await call('POST', '/credits/requests', 'credit', { amount: 1_200_000, months: 3, reason: 'E2E kredit sababi' });
    expect(created.status).toBe(201);
    expect(created.data).toMatchObject({ status: 'pending', amount: 1_200_000, userId });
    const id = created.data.id as number;
    expect((await call('POST', '/credits/requests', 'credit', { amount: 100_000, months: 1 })).status, 'one open credit at a time').toBe(403);

    // Faqat superadmin tasdiqlaydi; berishdan oldin ushlanma yo'q.
    expect((await call('POST', `/credits/${id}/decide`, 'manager', { decision: 'approved' })).status).toBe(403);
    expect((await call('POST', `/credits/${id}/disburse`, 'superadmin', { method: 'card' })).status, 'not approved yet').toBe(409);
    expect((await call('POST', `/credits/${id}/decide`, 'superadmin', { decision: 'approved', amount: 1_500_000 })).status, 'cannot raise').toBe(400);
    const approved = await call('POST', `/credits/${id}/decide`, 'superadmin', { decision: 'approved', amount: 1_200_000, note: 'E2E tasdiq' });
    expect(approved.status).toBe(201);
    expect(approved.data.status).toBe('approved');

    const disbursed = await call('POST', `/credits/${id}/disburse`, 'superadmin', { method: 'card' });
    expect(disbursed.status).toBe(201);
    expect(disbursed.data.status).toBe('active');
    const firstMonth = disbursed.data.firstMonth as string;
    expect(firstMonth > new Date().toISOString().slice(0, 7)).toBe(true);

    // Oylikdan ushlash: 3 oy → 400 000 dan.
    const slip = async () => (await call('GET', `/finance/payslips?month=${firstMonth}`, 'superadmin')).data.items.find((item: { userId: number }) => item.userId === userId);
    expect(await slip()).toMatchObject({ salary: 3_000_000, loan: 400_000, total: 2_600_000 });
    const payout = await call('POST', '/finance/payouts', 'superadmin', { userId, month: firstMonth, kind: 'salary', amount: 1_000_000, method: 'card' });
    expect(payout.status).toBe(201);
    let overview = (await call('GET', '/credits/me', 'credit')).data;
    expect(overview.loans[0]).toMatchObject({ status: 'active', repaid: 400_000 });
    expect(overview.loans[0].events.map((event: { action: string }) => event.action)).toEqual(['requested', 'approved', 'disbursed']);

    // Berilgan oylik bekor qilinsa, ushlanma ham bekor.
    expect((await call('POST', `/finance/payouts/${payout.data.id}/cancel`, 'superadmin', { reason: 'E2E bekor' })).status).toBe(201);
    overview = (await call('GET', '/credits/me', 'credit')).data;
    expect(overview.loans[0].repaid).toBe(0);

    // Berilgan kreditni bekor qilib bo'lmaydi; superadmin ro'yxatida ko'rinadi, xodimning o'zi ko'ra olmaydi.
    expect((await call('POST', `/credits/${id}/cancel`, 'superadmin', { reason: 'E2E' })).status).toBe(409);
    const listed = await call('GET', '/credits?status=active', 'superadmin');
    expect(listed.status).toBe(200);
    expect(listed.data.some((row: { id: number }) => row.id === id)).toBe(true);
    expect((await call('GET', '/credits', 'credit')).status).toBe(403);

    // Sozlamalar: faqat superadmin.
    expect((await call('PUT', '/credits/settings', 'manager', { minScore: 10 })).status).toBe(403);
    const settings = await call('GET', '/credits/settings', 'superadmin');
    expect(settings.data).toMatchObject({ disabledRoles: ['publisher', 'yurist'], maxMonths: 6, maxMultiplier: 3, minScore: 50 });
  });

  it('shows the employee their own month (KPI penalty, fines, salary left) for the top bar', async () => {
    const userId = Number((await db.query(
      `INSERT INTO users (full_name, email, password_hash, role, filial_id, monthly_salary, created_at)
       VALUES ('E2E Oy xodim', 'e2e-month@test.local', $1, 'teacher', $2, 2000000, now() - interval '1 year') RETURNING id`,
      [await bcrypt.hash(PASSWORD, 10), filialId],
    )).rows[0].id);
    const login = await call('POST', '/auth/login', undefined, { email: 'e2e-month@test.local', password: PASSWORD });
    expect(login.status).toBe(200);
    tokens.month = login.data.accessToken;

    // Jarima yozilgach hisob (kesh bo'sh) o'zgarishni ko'rsatadi.
    expect((await call('POST', '/kpi/penalties', 'superadmin', { userId, amount: 50_000, reason: 'E2E jarima' })).status).toBe(201);
    const mine = await call('GET', '/finance/my-month', 'month');
    expect(mine.status).toBe(200);
    expect(mine.data).toMatchObject({ applicable: true, salary: 2_000_000, kpiPenalty: 50_000, fines: 0, loan: 0 });
    expect(mine.data.kpi).toBe(-50_000);
    expect(mine.data.total).toBe(1_950_000);
    expect(mine.data.remaining).toBe(1_950_000);

    // Oylik hisoblanmaydigan rolda (superadmin) hech narsa chiqmaydi, o'quvchiga yopiq.
    const admin = await call('GET', '/finance/my-month', 'superadmin');
    expect(admin.status).toBe(200);
    expect(admin.data).toEqual({ applicable: false });
    expect((await call('GET', '/finance/my-month')).status).toBe(401);
  });

  it('validates input', async () => {
    expect((await call('POST', '/book-orders', 'manager', { items: [] })).status).toBe(400);
    expect((await call('POST', '/books', 'manager', { title: 'E2E x', unknownField: 1 })).status).toBe(400);
  });
});
