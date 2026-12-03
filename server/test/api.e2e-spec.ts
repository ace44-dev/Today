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
const ROLES = ['admin', 'manager', 'examiner', 'publisher'] as const;
const emailOf = (role: string) => `e2e-${role}@test.local`;

const db = new pg.Client({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_DATABASE,
});

const tokens: Record<string, string> = {};

async function call(method: string, path: string, role?: string, body?: unknown) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(role ? { authorization: `Bearer ${tokens[role]}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, data: text ? JSON.parse(text) : null };
}

async function cleanup() {
  await db.query(
    `DELETE FROM book_payments WHERE order_id IN (SELECT id FROM book_orders WHERE branch LIKE 'E2E %')`,
  );
  await db.query(`DELETE FROM book_orders WHERE branch LIKE 'E2E %'`);
  await db.query(`DELETE FROM books WHERE title LIKE 'E2E %'`);
  await db.query(`DELETE FROM student_intakes WHERE full_name LIKE 'E2E %'`);
  await db.query(`DELETE FROM exam_questions WHERE subject = 'E2E Fan'`);
  await db.query(`DELETE FROM users WHERE email LIKE 'e2e-%@test.local'`);
}

describe.skipIf(!process.env.E2E)('API (role matrix + order flow + exam flow)', () => {
  let bookId: number;
  let orderId: number;

  beforeAll(async () => {
    await db.connect();
    await cleanup();
    const hash = await bcrypt.hash(PASSWORD, 10);
    for (const role of ROLES) {
      await db.query(
        'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
        [`E2E ${role}`, emailOf(role), hash, role],
      );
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
    expect((await call('POST', '/auth/login', undefined, { email: emailOf('admin'), password: 'wrong-password-1' })).status).toBe(401);
    expect((await call('GET', '/books')).status).toBe(401);
    expect((await call('GET', '/finance/summary')).status).toBe(401);
  });

  it('enforces the role matrix', async () => {
    const matrix: [string, string, Record<string, number>][] = [
      ['GET', '/books', { admin: 200, manager: 200, publisher: 200, examiner: 403 }],
      ['GET', '/finance/payments', { admin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/notifications', { admin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/finance/debts', { admin: 200, manager: 200, publisher: 403, examiner: 403 }],
      ['GET', '/finance/summary', { admin: 200, manager: 403, publisher: 403, examiner: 403 }],
      ['GET', '/publisher/orders', { admin: 200, publisher: 200, manager: 403, examiner: 403 }],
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
    expect((await status('publisher', 'delivered')).status).toBe(201);
    expect((await status('publisher', 'cancelled')).status, 'delivered is final').toBeGreaterThanOrEqual(400);
  });

  it('records payments and does not let the paid amount decrease', async () => {
    const pay = (amount: number) => call('PATCH', `/book-orders/${orderId}/payment`, 'manager', { paidAmount: amount });
    expect((await pay(10000)).status).toBe(200);
    expect((await pay(5000)).status, 'paid amount cannot go down').toBeGreaterThanOrEqual(400);
    expect((await call('PATCH', `/book-orders/${orderId}/payment`, 'publisher', { paidAmount: 20000 })).status).toBe(403);
  });

  it('runs the exam flow in the examiner/manager cabinet (no tablets)', async () => {
    for (const level of [1, 2, 3]) {
      for (let n = 0; n < 12; n += 1) {
        await db.query(
          'INSERT INTO exam_questions (subject, level, position, prompt, answer) VALUES ($1, $2, $3, $4, $5)',
          ['E2E Fan', level, n, `E2E savol ${level}-${n}`, `javob ${level}-${n}`],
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
    expect(queue.data.tablets).toBeUndefined();
    expect(queue.data.students.some((student: { id: string }) => student.id === id)).toBe(true);
    expect((await call('GET', '/students/exam/queue', 'publisher')).status).toBe(403);
    expect((await call('GET', '/students/tablets/1/current', 'examiner')).status, 'tablet endpoints are gone').toBe(404);

    expect((await call('GET', `/students/${id}/test`, 'examiner')).status, 'no test before start').toBe(409);
    expect((await call('POST', `/students/${id}/start`, 'publisher', { subject: 'E2E Fan' })).status).toBe(403);
    expect((await call('POST', `/students/${id}/start`, 'manager', { subject: 'Yo‘q fan' })).status).toBe(400);

    const started = await call('POST', `/students/${id}/start`, 'manager', { subject: 'E2E Fan' });
    expect(started.status).toBe(200);
    expect(started.data.examStatus).toBe('in_progress');

    const test = await call('GET', `/students/${id}/test`, 'examiner');
    expect(test.status).toBe(200);
    expect(test.data.questions).toHaveLength(30);
    expect(JSON.stringify(test.data)).not.toMatch(/answerIndex|"answer"/);

    const cancelled = await call('POST', `/students/${id}/cancel-test`, 'examiner');
    expect(cancelled.status).toBe(200);
    expect(cancelled.data.examStatus).toBe('waiting');
    expect((await call('GET', `/students/${id}/test`, 'examiner')).status).toBe(409);

    expect((await call('POST', `/students/${id}/start`, 'examiner', { subject: 'E2E Fan' })).status).toBe(200);
    const stored = await db.query('SELECT test_questions FROM student_intakes WHERE id = $1', [id]);
    const correct: number[] = stored.rows[0].test_questions.map((q: { answerIndex: number }) => q.answerIndex);

    expect((await call('POST', `/students/${id}/tests`, 'examiner', { subject: 'E2E Fan', answers: [0] })).status, 'all questions required').toBe(400);
    const done = await call('POST', `/students/${id}/tests`, 'manager', { subject: 'E2E Fan', answers: correct });
    expect(done.status).toBe(201);
    expect(done.data).toMatchObject({ score: 30, total: 30, reached_level: 3, status: 'tested' });
    expect((await call('POST', `/students/${id}/tests`, 'manager', { subject: 'E2E Fan', answers: correct })).status, 'cannot submit twice').toBe(409);

    const student = await call('GET', `/students/${id}`, 'manager');
    expect(student.data.testResults[0]).toMatchObject({ subject: 'E2E Fan', score: 30, reached_level: 3 });
    expect(student.data.examStatus).toBe('completed');
    expect((await call('GET', `/students/${id}/group-suggestions`, 'manager')).status).toBe(200);
  });

  it('validates input', async () => {
    expect((await call('POST', '/book-orders', 'manager', { items: [] })).status).toBe(400);
    expect((await call('POST', '/books', 'manager', { title: 'E2E x', unknownField: 1 })).status).toBe(400);
  });
});
