import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { FilialScope } from '../filials/filial-scope.js';
import { DataSource, type EntityManager } from 'typeorm';
import { allocatePayments, branchDebtCents, cents } from './allocation.js';
import { countReceived, ReceivingError, type SentLine } from './receiving.js';
import { canDecidePayment, givableCents, type ReceiverKind } from './book-payments-logic.js';
import { likeTerm } from '../common/pagination.js';
import type {
  AdjustStockDto, CollectDto, CreatePrintOrderDto, CreateRequestDto, HandOutDto, LineDto, ReceiveDto, RecordPaymentDto, ShipRequestDto, SupplierPaymentDto,
} from './bookflow.dto.js';

export const WAREHOUSE = 'warehouse';
/** Tiyindagi summa xato xabarlari uchun: 9000000 -> "90 000". */
const som = (tiyin: number) => new Intl.NumberFormat('ru-RU').format(Math.round(tiyin) / 100);
const PRINT_NEXT: Record<string, string> = { new: 'preparing', preparing: 'ready', ready: 'delivering', delivering: 'delivered' };
const TERM_KEY = 'bookflow.paymentTermDays';
const COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a'];

type Actor = { sub: number; role: string };

/** Filial → markaz to'lovi ustunlari (kim berdi, kimga, holat). */
const PAYMENT_COLUMNS = `p.id::text AS id, p.branch_id AS "branchId", p.amount::float8 AS amount, p.paid_on::text AS "paidOn", p.note,
  p.created_at AS "createdAt", u.full_name AS by, p.status, p.receiver_kind AS "receiverKind", p.receiver_user_id AS "receiverUserId",
  r.full_name AS "receiverName", d.full_name AS "decidedBy", p.decided_at AS "decidedAt", p.reject_note AS "rejectNote"`;
const RECEIVER_LABEL: Record<ReceiverKind, string> = { warehouse: 'Ombor', chief_accountant: 'Bosh moliyaçi', accountant: 'Filial moliyaçisi' };

/** `YYYY-MM-DD` haqiqiy kalendar sanasimi (2026-02-31 kabilarni rad etadi). */
export const isRealDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** Filial nomidan barqaror identifikator (klientdagi `branchId`). */
export const branchSlug = (name: string) =>
  name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'filial';

const num = (prefix: string, alias: string) => `'${prefix}-' || extract(year FROM ${alias}.created_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(${alias}.id::text, 4, '0')`;

@Injectable()
export class BookflowService {
  constructor(private readonly dataSource: DataSource) {}

  // ---- Yordamchilar ----

  /** Faol filiallar (barqaror `book_key` bilan) va eski yozuvlardagi nomlar. */
  private async branchNames(manager: EntityManager | DataSource = this.dataSource): Promise<{ id: string; name: string; filialId: number | null }[]> {
    const filials: { id: number; name: string; bookKey: string }[] = await manager.query(
      `SELECT id, name || ' filiali' AS name, book_key AS "bookKey" FROM filials WHERE is_active = true ORDER BY id`,
    );
    const result = filials.map((filial) => ({ id: filial.bookKey, name: filial.name, filialId: filial.id as number | null }));
    // Faol filialga tegishli bo'lmagan eski kalitlar (o'chirilgan filial yozuvlari) ko'rinib turishi uchun.
    const legacy: { id: string; name: string }[] = await manager.query(
      `SELECT DISTINCT ON (branch_id) branch_id AS id, branch_name AS name FROM bf_requests
       WHERE branch_id NOT IN (SELECT book_key FROM filials) ORDER BY branch_id, created_at DESC`,
    );
    for (const row of legacy) result.push({ id: row.id, name: row.name, filialId: null });
    return result;
  }

  /** Filial xodimi faqat o'z filiali bilan ishlaydi. */
  private async ownBranch(actor: Actor): Promise<string | null> {
    if (actor.role !== 'branch') return null;
    const [row] = await this.dataSource.query(
      `SELECT f.book_key AS "bookKey" FROM users u JOIN filials f ON f.id = u.filial_id WHERE u.id = $1`,
      [actor.sub],
    );
    if (!row) throw new ForbiddenException('Hisobingizga filial biriktirilmagan.');
    return row.bookKey as string;
  }

  private async assertBranch(actor: Actor, branchId: string) {
    const own = await this.ownBranch(actor);
    if (own !== null && own !== branchId) throw new ForbiddenException('Bu filial sizga tegişli emas.');
  }

  private async lock(manager: EntityManager) {
    await manager.query(`SELECT pg_advisory_xact_lock(7340001)`);
  }

  private async stockOf(manager: EntityManager, location: string, bookId: number): Promise<number> {
    const [row] = await manager.query(`SELECT COALESCE(SUM(delta), 0)::int AS qty FROM bf_movements WHERE location_id = $1 AND book_id = $2`, [location, bookId]);
    return row.qty;
  }

  private async move(manager: EntityManager, location: string, bookId: number, delta: number, kind: string, note: string) {
    if (delta === 0) return;
    await manager.query(`INSERT INTO bf_movements (location_id, book_id, delta, kind, note) VALUES ($1, $2, $3, $4, $5)`, [location, bookId, delta, kind, note]);
  }

  /** Narxsiz kitob filial qarziga yoki sotuvga yozilmaydi: narxni Yoshulli Kitoblar bo'limida qo'yadi. */
  private async mustHavePrice(manager: EntityManager, bookId: number, title: string) {
    const [row] = await manager.query(`SELECT COALESCE(sale_price, price) AS price FROM books WHERE id = $1`, [bookId]);
    if (row?.price == null) throw new BadRequestException(`“${title}” kitobining narxi kiritilmagan. Yoşulli Kitoblar bölimida narx qöyganidan keyin yuboring.`);
  }

  private async titleOf(manager: EntityManager, bookId: number): Promise<string> {
    const [row] = await manager.query(`SELECT title FROM books WHERE id = $1`, [bookId]);
    return row?.title ?? 'Kitob';
  }

  /** Bir xil kitoblarni birlashtiradi va katalogda borligini tekshiradi. */
  /** `requireActive`: yangi so'rov va bosma buyurtmada faqat faol kitoblar; berilgan so'rovni yuborish va sotish arxivlangan kitobga ham ochiq qoladi. */
  private async cleanLines(manager: EntityManager, lines: LineDto[], requireActive = false): Promise<{ bookId: number; quantity: number }[]> {
    const merged = new Map<number, number>();
    for (const line of lines) {
      const bookId = Number(line.bookId);
      const quantity = Math.floor(Number(line.quantity));
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      merged.set(bookId, (merged.get(bookId) ?? 0) + quantity);
    }
    if (merged.size === 0) throw new BadRequestException('Kamida bitta kitob va soni kerak.');
    const found: { id: number; is_active: boolean }[] = await manager.query(`SELECT id, is_active FROM books WHERE id = ANY($1::int[])`, [[...merged.keys()]]);
    if (found.length !== merged.size) throw new BadRequestException('Kitob katalogda topilmadi.');
    if (requireActive && found.some((book) => !book.is_active)) throw new BadRequestException('Arxivlangan kitobni so\'rab yoki buyurtma qilib bo\'lmaydi.');
    return [...merged].map(([bookId, quantity]) => ({ bookId, quantity }));
  }

  // ---- Holat (o'qish) ----

  /** Superadmin bitta filialni tanlagan bo'lsa, kitob oqimi ham faqat shu filial bo'yicha ko'rsatiladi. */
  private async chosenBranch(actor: Actor, filial?: FilialScope): Promise<string | null> {
    if (actor.role !== 'superadmin' || !filial || filial.ids.length !== 1 || filial.allowed.length < 2) return null;
    const [row] = await this.dataSource.query(`SELECT book_key AS "bookKey" FROM filials WHERE id = $1`, [filial.ids[0]]);
    return (row?.bookKey as string | undefined) ?? null;
  }

  async state(actor: Actor, filial?: FilialScope) {
    const own = (await this.ownBranch(actor)) ?? (await this.chosenBranch(actor, filial));
    const scope = own !== null;
    const p = scope ? [own] : [];
    const branchFilter = (column: string) => (scope ? `WHERE ${column} = $1` : '');

    const books = await this.dataSource.query(`SELECT id::text AS id, title, COALESCE(NULLIF(btrim(category), ''), 'Kitob') AS category, COALESCE(sale_price, price)::float8 AS price, is_active AS active FROM books ORDER BY title`);
    const branches = await this.branchNames();

    const stockRows: { loc: string; book: string; qty: number }[] = await this.dataSource.query(
      `SELECT location_id AS loc, book_id::text AS book, SUM(delta)::int AS qty FROM bf_movements
       ${scope ? 'WHERE location_id = $1' : ''} GROUP BY location_id, book_id`, p);
    const stock: Record<string, Record<string, number>> = {};
    for (const row of stockRows) (stock[row.loc] ??= {})[row.book] = row.qty;

    const requests = await this.dataSource.query(
      `SELECT r.id::text AS id, ${num('SO', 'r')} AS number, r.branch_id AS "branchId", r.created_at AS "createdAt", r.note, r.cancelled,
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'quantity', l.quantity) ORDER BY l.book_id) FROM bf_request_lines l WHERE l.request_id = r.id), '[]'::json) AS lines,
              COALESCE((SELECT json_agg(po.print_order_id::text ORDER BY po.print_order_id) FROM bf_print_order_requests po WHERE po.request_id = r.id), '[]'::json) AS "printOrderIds"
       FROM bf_requests r ${branchFilter('r.branch_id')} ORDER BY r.created_at DESC, r.id DESC`, p);

    const shipments = await this.dataSource.query(
      `SELECT s.id::text AS id, 'YU-' || extract(year FROM s.shipped_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(s.id::text, 4, '0') AS number,
              s.request_id::text AS "requestId", s.branch_id AS "branchId", s.shipped_at AS "shippedAt", s.due_date::text AS "dueDate",
              s.received_at AS "receivedAt", s.receive_note AS "receiveNote",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'quantity', COALESCE(l.received_quantity, l.quantity), 'sentQuantity', l.quantity, 'unitPrice', l.unit_price::float8) ORDER BY l.book_id) FROM bf_shipment_lines l WHERE l.shipment_id = s.id), '[]'::json) AS lines
       FROM bf_shipments s ${branchFilter('s.branch_id')} ORDER BY s.shipped_at DESC, s.id DESC`, p);

    // Qarzni faqat oluvchi "oldim" degan (tasdiqlangan) pul kamaytiradi.
    const payments: { id: string; branchId: string; amount: number; paidOn: string; note: string; createdAt: string; by: string | null }[] = await this.dataSource.query(
      `SELECT ${PAYMENT_COLUMNS}
       FROM bf_payments p LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users r ON r.id = p.receiver_user_id LEFT JOIN users d ON d.id = p.decided_by
       WHERE p.voided_at IS NULL AND p.status = 'confirmed' ${scope ? 'AND p.branch_id = $1' : ''} ORDER BY p.paid_on DESC, p.id DESC`, p);
    // "Berdim" deyilgan, lekin hali tasdiqlanmagan yoki rad etilgan pullar (oxirgi 60 kun).
    const paymentRequests = await this.dataSource.query(
      `SELECT ${PAYMENT_COLUMNS}
       FROM bf_payments p LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users r ON r.id = p.receiver_user_id LEFT JOIN users d ON d.id = p.decided_by
       WHERE p.voided_at IS NULL AND (p.status = 'pending' OR (p.status = 'rejected' AND p.decided_at > now() - interval '60 days'))
         ${scope ? 'AND p.branch_id = $1' : ''} ORDER BY p.created_at DESC, p.id DESC`, p);

    const sales = await this.dataSource.query(
      `SELECT s.id::text AS id, s.branch_id AS "branchId", s.student_id AS "studentId", s.student_name AS "studentName", s.book_id::text AS "bookId",
              s.quantity, s.unit_price::float8 AS "unitPrice", s.paid::float8 AS paid, s.note, s.created_at AS "createdAt",
              COALESCE((SELECT json_agg(json_build_object('id', sp.id::text, 'amount', sp.amount::float8, 'at', sp.created_at) ORDER BY sp.created_at, sp.id)
                        FROM bf_sale_payments sp WHERE sp.sale_id = s.id), '[]'::json) AS payments
       FROM bf_sales s WHERE s.voided_at IS NULL ${scope ? 'AND s.branch_id = $1' : ''} ORDER BY s.created_at DESC, s.id DESC`, p);

    // Qarz: yuborma narxi − topshirilgan pul; pul eng eski yubormadan boshlab yopiladi.
    const allocation = allocatePayments(
      shipments.map((item: { id: string; branchId: string; shippedAt: string; lines: { quantity: number; unitPrice: number }[] }) => ({
        id: Number(item.id), branchId: item.branchId, shippedAt: new Date(item.shippedAt).toISOString(),
        total: item.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0),
      })),
      payments.map((item) => ({ branchId: item.branchId, paidOn: item.paidOn, amount: item.amount })),
    );
    for (const item of shipments) {
      const own = allocation.get(Number(item.id));
      item.paidAmount = own?.paid ?? 0;
      item.paidAt = own?.paidAt ?? null;
    }

    const printOrders = await this.dataSource.query(
      `SELECT o.id::text AS id, ${num('TP', 'o')} AS number, o.created_at AS "createdAt", o.status, o.note, o.received_at AS "receivedAt",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'quantity', l.quantity, 'receivedQuantity', l.received_quantity, 'unitPrice', l.unit_price::float8) ORDER BY l.book_id) FROM bf_print_order_lines l WHERE l.print_order_id = o.id), '[]'::json) AS lines,
              COALESCE((SELECT json_agg(pr.request_id::text ORDER BY pr.request_id) FROM bf_print_order_requests pr WHERE pr.request_id IS NOT NULL AND pr.print_order_id = o.id), '[]'::json) AS "requestIds"
       FROM bf_print_orders o
       ${scope ? `WHERE EXISTS (SELECT 1 FROM bf_print_order_requests pr JOIN bf_requests r ON r.id = pr.request_id WHERE pr.print_order_id = o.id AND r.branch_id = $1)` : ''}
       ORDER BY o.created_at DESC, o.id DESC`, p);

    const movements = await this.dataSource.query(
      `SELECT 'mov-' || id AS id, at, location_id AS "locationId", book_id::text AS "bookId", delta, kind, note
       FROM bf_movements ${scope ? 'WHERE location_id = $1' : ''} ORDER BY at DESC, id DESC LIMIT 1000`, p);

    const [term] = await this.dataSource.query(`SELECT value FROM settings WHERE key = $1`, [TERM_KEY]);
    const paymentTermDays = Math.min(120, Math.max(1, Math.floor(Number(term?.value ?? 14)) || 14));

    return {
      version: 1,
      branches: scope ? branches.filter((branch) => branch.id === own) : branches,
      books: books.map((book: { id: string; title: string; category: string; price: number; active: boolean }) => ({
        ...book,
        cover: book.title.toUpperCase().slice(0, 28),
        coverColor: COLORS[Number(book.id) % COLORS.length],
      })),
      stock, requests, shipments, payments, paymentRequests, sales, printOrders, movements, paymentTermDays, seq: 0,
    };
  }

  /** Nashriyot portali uchun: ombor mudirining tipografiya buyurtmalari (kitob nomlari bilan). */
  async printOrdersForPublisher() {
    return this.dataSource.query(
      `SELECT o.id::text AS id, ${num('TP', 'o')} AS number, o.created_at AS "createdAt", o.status, o.note, o.received_at AS "receivedAt",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'title', b.title, 'quantity', l.quantity, 'receivedQuantity', l.received_quantity, 'unitPrice', l.unit_price::float8) ORDER BY b.title)
                        FROM bf_print_order_lines l JOIN books b ON b.id = l.book_id WHERE l.print_order_id = o.id), '[]'::json) AS lines,
              COALESCE((SELECT json_agg(r.branch_name ORDER BY r.branch_name) FROM bf_print_order_requests pr
                        JOIN bf_requests r ON r.id = pr.request_id WHERE pr.print_order_id = o.id), '[]'::json) AS "forBranches"
       FROM bf_print_orders o ORDER BY o.created_at DESC, o.id DESC`,
    );
  }

  // ---- Nashriyot hisobi (ombor ↔ nashriyot) ----

  /**
   * Nashriyotga qarz: omborga **kelgan** tipografiya buyurtmalari (kelgan son × narx) minus ombor yozgan to'lovlar.
   * To'lov eng eski qabul qilingan buyurtmadan boshlab yopadi (filial hisobi bilan bir xil qoida).
   */
  async supplierLedger() {
    const orders: { id: number; number: string; createdAt: string; receivedAt: string | null; status: string; total: number; ordered: number }[] = await this.dataSource.query(
      `SELECT o.id, ${num('TP', 'o')} AS number, o.created_at AS "createdAt", o.received_at AS "receivedAt", o.status,
              COALESCE(SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price), 0)::float8 AS total,
              COALESCE(SUM(l.quantity * l.unit_price), 0)::float8 AS ordered
       FROM bf_print_orders o LEFT JOIN bf_print_order_lines l ON l.print_order_id = o.id
       GROUP BY o.id ORDER BY o.created_at DESC, o.id DESC`);
    const supplierColumns = `p.id::text AS id, p.amount::float8 AS amount, p.paid_on::text AS "paidOn", p.note, p.created_at AS "createdAt", u.full_name AS by,
              p.status, d.full_name AS "decidedBy", p.decided_at AS "decidedAt", p.reject_note AS "rejectNote"`;
    const payments: { id: string; amount: number; paidOn: string; note: string; createdAt: string; by: string | null }[] = await this.dataSource.query(
      `SELECT ${supplierColumns} FROM bf_supplier_payments p LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users d ON d.id = p.decided_by
       WHERE p.voided_at IS NULL AND p.status = 'confirmed' ORDER BY p.paid_on DESC, p.id DESC`);
    const paymentRequests: { amount: number; status: string }[] = await this.dataSource.query(
      `SELECT ${supplierColumns} FROM bf_supplier_payments p LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users d ON d.id = p.decided_by
       WHERE p.voided_at IS NULL AND (p.status = 'pending' OR (p.status = 'rejected' AND p.decided_at > now() - interval '60 days'))
       ORDER BY p.created_at DESC, p.id DESC`);
    const received = orders.filter((order) => order.receivedAt);
    const allocation = allocatePayments(
      received.map((order) => ({ id: order.id, branchId: 'supplier', shippedAt: new Date(order.receivedAt as string).toISOString(), total: order.total })),
      payments.map((item) => ({ branchId: 'supplier', paidOn: item.paidOn, amount: item.amount })),
    );
    const owed = received.reduce((sum, order) => sum + cents(order.total), 0);
    const paid = payments.reduce((sum, item) => sum + cents(item.amount), 0);
    return {
      orders: orders.map((order) => ({
        id: String(order.id), number: order.number, createdAt: order.createdAt, receivedAt: order.receivedAt, status: order.status,
        total: order.receivedAt ? order.total : order.ordered,
        paid: allocation.get(order.id)?.paid ?? 0,
        paidAt: allocation.get(order.id)?.paidAt ?? null,
      })),
      payments,
      paymentRequests,
      /** Ombor "berdim" degan, nashriyot hali "oldim" demagan summa. */
      awaiting: paymentRequests.filter((item) => item.status === 'pending').reduce((sum, item) => sum + cents(item.amount), 0) / 100,
      owed: owed / 100,
      paid: paid / 100,
      debt: Math.max(owed - paid, 0) / 100,
      /** Hali omborga kelmagan (tayyorlanmoqda/yo'lda) buyurtmalar qiymati: qarzga hali kirmagan. */
      pending: orders.filter((order) => !order.receivedAt).reduce((sum, order) => sum + cents(order.ordered), 0) / 100,
    };
  }

  private async supplierDebtCents(manager: EntityManager): Promise<number> {
    const [owed] = await manager.query(
      `SELECT COALESCE(SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price), 0)::float8 AS total
       FROM bf_print_orders o JOIN bf_print_order_lines l ON l.print_order_id = o.id WHERE o.received_at IS NOT NULL`);
    const [paid] = await manager.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM bf_supplier_payments WHERE voided_at IS NULL AND status = 'confirmed'`);
    return Math.max(cents(owed.total) - cents(paid.total), 0);
  }

  private async supplierPendingCents(manager: EntityManager): Promise<number> {
    const [row] = await manager.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM bf_supplier_payments WHERE voided_at IS NULL AND status = 'pending'`);
    return cents(row.total);
  }

  async recordSupplierPayment(dto: SupplierPaymentDto, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [today] = await manager.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS d`);
      if (dto.paidOn && !isRealDate(dto.paidOn)) throw new BadRequestException('Sana notöğri.');
      if (dto.paidOn && dto.paidOn > today.d) throw new BadRequestException('Kelajak sanasini kiritib bölmaydi.');
      const debt = await this.supplierDebtCents(manager);
      const pending = await this.supplierPendingCents(manager);
      const free = givableCents(debt, pending);
      const amount = cents(dto.amount);
      if (debt === 0) throw new BadRequestException('Naşriyot oldida qarz yöq.');
      if (free === 0) throw new BadRequestException(`Qarzning hammasi uçun pul berilgan, naşriyot "oldim" deyişini kuting (${som(pending)} söm).`);
      if (amount > free) throw new BadRequestException(`Summa qarzdan oşib ketdi (qarz ${som(debt)} söm${pending ? `, ${som(pending)} söm tasdiq kutmoqda` : ''}).`);
      // Ombor "berdim" deydi — naşriyot "oldim" bosgandagina qarz kamayadi. Superadmin tuzatiş uçun darrov tasdiqlangan yozadi.
      const status = actor.role === 'superadmin' ? 'confirmed' : 'pending';
      const [row] = await manager.query(
        `INSERT INTO bf_supplier_payments (amount, paid_on, note, created_by, status, decided_by, decided_at)
         VALUES ($1, COALESCE($2::date, $3::date), $4, $5, $6, $7, $8) RETURNING id`,
        [amount / 100, dto.paidOn ?? null, today.d, (dto.note ?? '').trim(), actor.sub, status, status === 'confirmed' ? actor.sub : null, status === 'confirmed' ? new Date() : null],
      );
      if (status === 'pending') {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT id, 'book_payment', $1, $2 FROM users WHERE role = 'publisher' AND is_active AND filial_id IS NULL`,
          [`Ombor ${som(amount)} söm berdim dedi`, 'Pulni olgan bölsangiz, "Hisob-kitob" böliminda "Oldim" ni bosing.'],
        );
      }
      return { id: String(row.id), status };
    });
  }

  async voidSupplierPayment(id: number, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      // Ombor faqat naşriyot hali "oldim" demagan pulni qaytaradi; tasdiqlanganini faqat superadmin bekor qiladi.
      const rows: { id: number }[] = await manager.query(
        `UPDATE bf_supplier_payments SET voided_at = now(), voided_by = $2 WHERE id = $1 AND voided_at IS NULL ${actor.role === 'superadmin' ? '' : `AND status = 'pending'`} RETURNING id`,
        [id, actor.sub]);
      if (!(Array.isArray(rows[0]) ? rows[0].length : rows.length)) throw new NotFoundException('Tölov topilmadi yoki allaqaçon bekor qilingan.');
      return { ok: true };
    });
  }

  /** Naşriyot: ombor bergan pulni "oldim" (qarz kamayadi) yoki "olmadim" deydi. */
  async decideSupplierPayment(id: number, accept: boolean, note: string, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [row] = await manager.query(`SELECT status, amount::float8 AS amount, created_by FROM bf_supplier_payments WHERE id = $1 AND voided_at IS NULL FOR UPDATE`, [id]);
      if (!row) throw new NotFoundException('Tölov topilmadi.');
      if (row.status !== 'pending') throw new ConflictException('Bu tölov allaqaçon körib çiqilgan.');
      if (actor.role !== 'publisher' && actor.role !== 'superadmin') throw new ForbiddenException('Buni faqat naşriyot tasdiqlaydi.');
      if (!accept && !note.trim()) throw new BadRequestException('Nega olmaganingizni qisqa yozing.');
      await manager.query(
        `UPDATE bf_supplier_payments SET status = $2, decided_by = $3, decided_at = now(), reject_note = $4 WHERE id = $1`,
        [id, accept ? 'confirmed' : 'rejected', actor.sub, accept ? '' : note.trim().slice(0, 300)],
      );
      if (row.created_by) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'book_payment', $2, $3)`,
          [row.created_by, accept ? `Naşriyot ${som(cents(row.amount))} söm oldim dedi` : `Naşriyot ${som(cents(row.amount))} söm olmadim dedi`, accept ? '' : note.trim().slice(0, 300)],
        );
      }
      return { ok: true };
    });
  }

  // ---- Filial ----

  async createRequest(dto: CreateRequestDto, actor: Actor) {
    await this.assertBranch(actor, dto.branchId);
    const branch = (await this.branchNames()).find((item) => item.id === dto.branchId);
    if (!branch) throw new BadRequestException('Filial topilmadi.');
    return this.dataSource.transaction(async (manager) => {
      const lines = await this.cleanLines(manager, dto.lines, true);
      const [row] = await manager.query(
        `INSERT INTO bf_requests (branch_id, branch_name, note, created_by) VALUES ($1, $2, $3, $4) RETURNING id`,
        [branch.id, branch.name, (dto.note ?? '').trim(), actor.sub],
      );
      for (const line of lines) {
        await manager.query(`INSERT INTO bf_request_lines (request_id, book_id, quantity) VALUES ($1, $2, $3)`, [row.id, line.bookId, line.quantity]);
      }
      return { id: String(row.id) };
    });
  }

  /** Hech narsa yuborilmagan so'rovni bekor qilish. */
  async cancelRequest(id: number, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [request] = await manager.query(`SELECT branch_id, cancelled FROM bf_requests WHERE id = $1 FOR UPDATE`, [id]);
      if (!request) throw new NotFoundException('Sörov topilmadi.');
      await this.assertBranch(actor, request.branch_id);
      if (request.cancelled) throw new ConflictException('Sörov allaqaçon bekor qilingan.');
      const [shipped] = await manager.query(`SELECT 1 FROM bf_shipments WHERE request_id = $1 LIMIT 1`, [id]);
      if (shipped) throw new ConflictException('Kitob yuborilgan sörovni bekor qilib bölmaydi.');
      await manager.query(`UPDATE bf_requests SET cancelled = true WHERE id = $1`, [id]);
      return { ok: true };
    });
  }

  async receiveShipment(id: number, actor: Actor, dto: ReceiveDto = {}) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [shipment] = await manager.query(
        `SELECT branch_id, received_at, 'YU-' || extract(year FROM shipped_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(id::text, 4, '0') AS number FROM bf_shipments WHERE id = $1 FOR UPDATE`, [id]);
      if (!shipment) throw new NotFoundException('Yuborma topilmadi.');
      await this.assertBranch(actor, shipment.branch_id);
      if (shipment.received_at) throw new ConflictException('Bu yuborma allaqaçon qabul qilingan.');
      const sent: SentLine[] = await manager.query(`SELECT book_id, quantity FROM bf_shipment_lines WHERE shipment_id = $1 ORDER BY book_id`, [id]);
      const counted = this.count(sent, dto);
      await manager.query(`UPDATE bf_shipments SET received_at = now(), receive_note = $2 WHERE id = $1`, [id, (dto.note ?? '').trim()]);
      for (const line of counted.lines) {
        await manager.query(`UPDATE bf_shipment_lines SET received_quantity = $3 WHERE shipment_id = $1 AND book_id = $2`, [id, line.bookId, line.got]);
        await this.move(manager, shipment.branch_id, line.bookId, line.got, 'shipment_in', `${shipment.number} · omborxonadan qabul qilindi${line.got < line.sent ? ` (kamomad ${line.sent - line.got})` : ''}`);
      }
      return { ok: true, shortage: counted.shortage };
    });
  }

  private count(sent: SentLine[], dto: ReceiveDto) {
    try {
      return countReceived(sent, dto.lines, dto.note);
    } catch (error) {
      if (error instanceof ReceivingError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  /** Filial kitobni o'quvchiga berdi: qoldiq kamayadi, kim va qancha pul bergani yoziladi. */
  async handOut(dto: HandOutDto, actor: Actor) {
    await this.assertBranch(actor, dto.branchId);
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const bookId = Number(dto.bookId);
      const [book] = await manager.query(`SELECT title, COALESCE(sale_price, price)::float8 AS price FROM books WHERE id = $1`, [bookId]);
      if (!book) throw new BadRequestException('Kitob katalogda topilmadi.');
      await this.mustHavePrice(manager, bookId, book.title);
      const have = await this.stockOf(manager, dto.branchId, bookId);
      if (dto.quantity > have) throw new BadRequestException(`Filialda faqat ${have} ta bor.`);

      let studentName = dto.studentName.trim();
      if (dto.studentId !== undefined) {
        const [student] = await manager.query(`SELECT full_name FROM school_students WHERE id = $1`, [dto.studentId]);
        if (!student) throw new BadRequestException('Öquvçi topilmadi.');
        studentName = student.full_name;
      }
      const total = cents(book.price * dto.quantity);
      const paid = dto.paid === undefined ? total : cents(dto.paid);
      if (paid > total) throw new BadRequestException(`Olingan pul kitob narxidan (${som(total)} söm) köp bölişi mumkin emas.`);

      const [sale] = await manager.query(
        `INSERT INTO bf_sales (branch_id, student_id, student_name, book_id, quantity, unit_price, paid, note, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [dto.branchId, dto.studentId ?? null, studentName, bookId, dto.quantity, book.price, paid / 100, (dto.note ?? '').trim(), actor.sub],
      );
      if (paid > 0) await manager.query(`INSERT INTO bf_sale_payments (sale_id, amount, created_by) VALUES ($1, $2, $3)`, [sale.id, paid / 100, actor.sub]);
      await this.move(manager, dto.branchId, bookId, -dto.quantity, 'handed_out', `${studentName} · ${book.title}`);
      return { ok: true };
    });
  }

  /** O'quvchi qisman to'lagan kitob uchun yana pul berdi. */
  async collectSale(id: number, dto: CollectDto, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [sale] = await manager.query(`SELECT branch_id, quantity, unit_price::float8 AS price, paid::float8 AS paid FROM bf_sales WHERE id = $1 AND voided_at IS NULL FOR UPDATE`, [id]);
      if (!sale) throw new NotFoundException('Yozuv topilmadi yoki bekor qilingan.');
      await this.assertBranch(actor, sale.branch_id);
      const left = cents(sale.price * sale.quantity) - cents(sale.paid);
      const amount = cents(dto.amount);
      if (left <= 0) throw new ConflictException('Bu kitob uçun pul töliq olingan.');
      if (amount > left) throw new BadRequestException(`Qolgan qarz ${som(left)} söm, undan köp kiritib bölmaydi.`);
      await manager.query(`UPDATE bf_sales SET paid = $2 WHERE id = $1`, [id, (cents(sale.paid) + amount) / 100]);
      await manager.query(`INSERT INTO bf_sale_payments (sale_id, amount, created_by) VALUES ($1, $2, $3)`, [id, amount / 100, actor.sub]);
      return { ok: true };
    });
  }

  /** Xato yozilgan berishni bekor qiladi: kitob filialga qaytadi, yozuv bazada qoladi (kim va qachon bekor qilgani bilan). */
  async voidSale(id: number, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [sale] = await manager.query(
        `SELECT s.branch_id, s.book_id, s.quantity, s.student_name, b.title FROM bf_sales s JOIN books b ON b.id = s.book_id
         WHERE s.id = $1 AND s.voided_at IS NULL FOR UPDATE OF s`, [id]);
      if (!sale) throw new NotFoundException('Yozuv topilmadi yoki allaqaçon bekor qilingan.');
      await this.assertBranch(actor, sale.branch_id);
      await manager.query(`UPDATE bf_sales SET voided_at = now(), voided_by = $2 WHERE id = $1`, [id, actor.sub]);
      await this.move(manager, sale.branch_id, sale.book_id, sale.quantity, 'adjust', `Beriş bekor qilindi: ${sale.student_name} · ${sale.title}`);
      return { ok: true };
    });
  }

  /** Kitob berish uchun o'quvchini qidirish (faqat ism va guruh). */
  async searchStudents(query: string) {
    const term = query.trim();
    if (term.length < 2) return [];
    return this.dataSource.query(
      `SELECT s.id, s.full_name AS "fullName", g.name AS "groupName"
       FROM school_students s JOIN school_groups g ON g.id = s.group_id
       WHERE s.is_active AND tt_fold(s.full_name) LIKE $1 ESCAPE '\\' ORDER BY s.full_name LIMIT 15`,
      [likeTerm(term)],
    );
  }

  // ---- Ombor mudiri ----

  /** Omborda bor kitobni so'rovga yuboradi (tipografiyasiz). */
  async shipRequest(id: number, dto: ShipRequestDto) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      if (!isRealDate(dto.dueDate)) throw new BadRequestException('Tölov muddati notöğri sana.');
      const [now] = await manager.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS d`);
      if (dto.dueDate < now.d) throw new BadRequestException('Tölov muddati ötgan sana bölişi mumkin emas.');
      const [request] = await manager.query(`SELECT id, branch_id, cancelled, ${num('SO', 'bf_requests')} AS number FROM bf_requests WHERE id = $1 FOR UPDATE`, [id]);
      if (!request || request.cancelled) throw new NotFoundException('Sörov topilmadi.');
      const lines = await this.cleanLines(manager, dto.lines);
      const outstanding: { book_id: number; qty: number }[] = await manager.query(
        `SELECT l.book_id, l.quantity - COALESCE((SELECT SUM(COALESCE(sl.received_quantity, sl.quantity)) FROM bf_shipment_lines sl JOIN bf_shipments s ON s.id = sl.shipment_id
                                                 WHERE s.request_id = l.request_id AND sl.book_id = l.book_id), 0) AS qty
         FROM bf_request_lines l WHERE l.request_id = $1`, [id]);
      for (const line of lines) {
        const title = await this.titleOf(manager, line.bookId);
        const need = Number(outstanding.find((item) => item.book_id === line.bookId)?.qty ?? 0);
        if (line.quantity > need) throw new BadRequestException(`“${title}”: söralganidan köp yuborib bölmaydi (qolgan ${need} ta).`);
        const have = await this.stockOf(manager, WAREHOUSE, line.bookId);
        if (line.quantity > have) throw new BadRequestException(`“${title}”: omborda yetarli emas (${have} ta bor).`);
        await this.mustHavePrice(manager, line.bookId, title);
      }
      const [shipment] = await manager.query(
        `INSERT INTO bf_shipments (request_id, branch_id, due_date) VALUES ($1, $2, $3::date)
         RETURNING id, 'YU-' || extract(year FROM shipped_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(id::text, 4, '0') AS number`,
        [id, request.branch_id, dto.dueDate]);
      for (const line of lines) {
        await manager.query(
          `INSERT INTO bf_shipment_lines (shipment_id, book_id, quantity, unit_price) SELECT $1, $2, $3, COALESCE(sale_price, price) FROM books WHERE id = $2`,
          [shipment.id, line.bookId, line.quantity]);
        await this.move(manager, WAREHOUSE, line.bookId, -line.quantity, 'shipment_out', `${shipment.number} · ${request.number} sörovi`);
      }
      return { id: String(shipment.id) };
    });
  }

  /** Filial pulni kimga bera oladi: ombor, bosh moliyachi(lar) va shu filial moliyachilari. */
  async paymentReceivers(branchId: string, actor: Actor) {
    await this.assertBranch(actor, branchId);
    const people: { id: number; fullName: string; role: ReceiverKind }[] = await this.dataSource.query(
      `SELECT u.id, u.full_name AS "fullName", u.role FROM users u
       WHERE u.is_active AND (u.role = 'chief_accountant'
          OR (u.role = 'accountant' AND u.filial_id = (SELECT id FROM filials WHERE book_key = $1)))
       ORDER BY u.role DESC, u.full_name`,
      [branchId],
    );
    return [
      { kind: 'warehouse' as const, userId: null, label: RECEIVER_LABEL.warehouse },
      ...people.map((person) => ({ kind: person.role, userId: person.id, label: `${RECEIVER_LABEL[person.role]}: ${person.fullName}` })),
    ];
  }

  /**
   * Filial pulni beradi ("berdim"): oluvchi "oldim" bosgandagina qarz kamayadi. Qarzdan (tasdiq kutayotganlarni ayirib) ko'p
   * berib bo'lmaydi. Superadmin tuzatish uchun darrov tasdiqlangan yozadi.
   */
  async recordPayment(dto: RecordPaymentDto, actor: Actor) {
    await this.assertBranch(actor, dto.branchId);
    const kind: ReceiverKind = dto.receiverKind ?? 'warehouse';
    if (kind !== 'warehouse') {
      const receivers = await this.paymentReceivers(dto.branchId, actor);
      if (!receivers.some((item) => item.kind === kind && item.userId === dto.receiverUserId)) throw new BadRequestException('Pulni oluvçi topilmadi.');
    }
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      if (!(await this.branchNames(manager)).some((branch) => branch.id === dto.branchId)) throw new BadRequestException('Filial topilmadi.');
      const [today] = await manager.query(`SELECT (now() AT TIME ZONE 'Asia/Tashkent')::date::text AS d`);
      if (dto.paidOn && !isRealDate(dto.paidOn)) throw new BadRequestException('Sana notöğri.');
      if (dto.paidOn && dto.paidOn > today.d) throw new BadRequestException('Kelajak sanasini kiritib bölmaydi.');
      const debt = await this.debtCents(manager, dto.branchId);
      const [pendingRow] = await manager.query(`SELECT COALESCE(SUM(amount), 0)::float8 AS total FROM bf_payments WHERE branch_id = $1 AND voided_at IS NULL AND status = 'pending'`, [dto.branchId]);
      const pending = cents(pendingRow.total);
      const free = givableCents(debt, pending);
      const amount = cents(dto.amount);
      if (debt === 0) throw new BadRequestException('Bu filialning qarzi yöq.');
      if (free === 0) throw new BadRequestException(`Qarzning hammasi uçun pul berilgan, "oldim" deyilişini kuting (${som(pending)} söm).`);
      if (amount > free) throw new BadRequestException(`Summa qarzdan oşib ketdi (qarz ${som(debt)} söm${pending ? `, ${som(pending)} söm tasdiq kutmoqda` : ''}).`);
      const status = actor.role === 'superadmin' ? 'confirmed' : 'pending';
      const [row] = await manager.query(
        `INSERT INTO bf_payments (branch_id, amount, paid_on, note, created_by, status, receiver_kind, receiver_user_id, decided_by, decided_at)
         VALUES ($1, $2, COALESCE($3::date, $4::date), $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
        [dto.branchId, amount / 100, dto.paidOn ?? null, today.d, (dto.note ?? '').trim(), actor.sub, status, kind,
          kind === 'warehouse' ? null : dto.receiverUserId, status === 'confirmed' ? actor.sub : null, status === 'confirmed' ? new Date() : null],
      );
      if (status === 'pending') {
        const branch = (await this.branchNames(manager)).find((item) => item.id === dto.branchId)?.name ?? 'Filial';
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body)
           SELECT id, 'book_payment', $1, $2 FROM users WHERE is_active AND ${kind === 'warehouse'
             ? `role = 'warehouse' AND (filial_id IS NULL OR filial_id = (SELECT id FROM filials WHERE book_key = $3))` : 'id = $3'}`,
          [`${branch}: kitob puli ${som(amount)} söm berdim dedi`, 'Pulni olgan bölsangiz, "Kitob puli" böliminda "Oldim" ni bosing.', kind === 'warehouse' ? dto.branchId : dto.receiverUserId],
        );
      }
      return { id: String(row.id), status };
    });
  }

  /** Oluvchi: "oldim" (qarz kamayadi) yoki "olmadim" (sababi bilan). */
  async decidePayment(id: number, accept: boolean, note: string, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [row] = await manager.query(
        `SELECT status, amount::float8 AS amount, created_by, receiver_kind AS "receiverKind", receiver_user_id AS "receiverUserId"
         FROM bf_payments WHERE id = $1 AND voided_at IS NULL FOR UPDATE`, [id]);
      if (!row) throw new NotFoundException('Tölov topilmadi.');
      if (row.status !== 'pending') throw new ConflictException('Bu tölov allaqaçon körib çiqilgan.');
      if (!canDecidePayment(row, actor)) throw new ForbiddenException('Bu pul sizga berilmagan.');
      if (!accept && !note.trim()) throw new BadRequestException('Nega olmaganingizni qisqa yozing.');
      await manager.query(
        `UPDATE bf_payments SET status = $2, decided_by = $3, decided_at = now(), reject_note = $4 WHERE id = $1`,
        [id, accept ? 'confirmed' : 'rejected', actor.sub, accept ? '' : note.trim().slice(0, 300)],
      );
      if (row.created_by) {
        await manager.query(
          `INSERT INTO user_notifications (user_id, kind, title, body) VALUES ($1, 'book_payment', $2, $3)`,
          [row.created_by, `${som(cents(row.amount))} söm: ${accept ? 'oldim deyildi' : 'olmadim deyildi'}`, accept ? '' : note.trim().slice(0, 300)],
        );
      }
      return { ok: true };
    });
  }

  /** Oluvchi uchun: menga berilgan kitob pullari (tasdiq kutayotganlar va oxirgi qarorlar). */
  async incomingPayments(actor: Actor) {
    const mine = actor.role === 'warehouse' ? `p.receiver_kind = 'warehouse'` : actor.role === 'superadmin' ? 'true' : `p.receiver_user_id = $1`;
    const rows = await this.dataSource.query(
      `SELECT ${PAYMENT_COLUMNS}, f.name AS "branchName"
       FROM bf_payments p LEFT JOIN users u ON u.id = p.created_by LEFT JOIN users r ON r.id = p.receiver_user_id LEFT JOIN users d ON d.id = p.decided_by
       LEFT JOIN filials f ON f.book_key = p.branch_id
       WHERE p.voided_at IS NULL AND ${mine}
       ORDER BY (p.status = 'pending') DESC, p.created_at DESC, p.id DESC LIMIT 200`,
      actor.role === 'warehouse' || actor.role === 'superadmin' ? [] : [actor.sub],
    );
    return rows;
  }

  /** Noto'g'ri yozilgan to'lovni bekor qiladi (yozuv bazada qoladi). Filial faqat o'zining tasdiqlanmagan "berdim"ini qaytara oladi. */
  async voidPayment(id: number, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [row] = await manager.query(`SELECT branch_id AS "branchId", status, created_by AS "createdBy" FROM bf_payments WHERE id = $1 AND voided_at IS NULL FOR UPDATE`, [id]);
      if (!row) throw new NotFoundException('Tölov topilmadi yoki allaqaçon bekor qilingan.');
      if (actor.role !== 'superadmin') {
        await this.assertBranch(actor, row.branchId);
        if (row.status !== 'pending' || row.createdBy !== actor.sub) throw new ForbiddenException('Faqat özingiz bergan, hali tasdiqlanmagan pulni qaytarib olasiz.');
      }
      await manager.query(`UPDATE bf_payments SET voided_at = now(), voided_by = $2 WHERE id = $1`, [id, actor.sub]);
      return { ok: true };
    });
  }

  private async debtCents(manager: EntityManager, branchId: string): Promise<number> {
    const totals: { total: number }[] = await manager.query(
      `SELECT COALESCE(SUM(COALESCE(l.received_quantity, l.quantity) * l.unit_price), 0)::float8 AS total FROM bf_shipments s JOIN bf_shipment_lines l ON l.shipment_id = s.id WHERE s.branch_id = $1 GROUP BY s.id`, [branchId]);
    const paid: { amount: number }[] = await manager.query(`SELECT amount::float8 AS amount FROM bf_payments WHERE branch_id = $1 AND voided_at IS NULL AND status = 'confirmed'`, [branchId]);
    return branchDebtCents(totals.map((row) => row.total), paid.map((row) => row.amount));
  }

  /** Yetmagan kitoblarni tipografiyaga buyurtma qiladi (so'rovga bog'lanishi mumkin). */
  async createPrintOrder(dto: CreatePrintOrderDto, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      const lines = await this.cleanLines(manager, dto.lines, true);
      const requestIds = [...new Set(dto.requestIds)];
      if (requestIds.length) {
        const found: { id: number }[] = await manager.query(`SELECT id FROM bf_requests WHERE id = ANY($1::int[])`, [requestIds]);
        if (found.length !== requestIds.length) throw new BadRequestException('Sörov topilmadi.');
      }
      const [order] = await manager.query(`INSERT INTO bf_print_orders (note, created_by) VALUES ($1, $2) RETURNING id`, [(dto.note ?? '').trim(), actor.sub]);
      for (const line of lines) await manager.query(`INSERT INTO bf_print_order_lines (print_order_id, book_id, quantity, unit_price) SELECT $1, $2, $3, COALESCE(price, 0) FROM books WHERE id = $2`, [order.id, line.bookId, line.quantity]);
      for (const requestId of requestIds) await manager.query(`INSERT INTO bf_print_order_requests (print_order_id, request_id) VALUES ($1, $2)`, [order.id, requestId]);
      return { id: String(order.id) };
    });
  }

  /** Tipografiya bosqichini bir qadam siljitadi (nashriyot yoki namuna rejimi). */
  async advancePrintOrder(id: number) {
    return this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(`SELECT status FROM bf_print_orders WHERE id = $1 FOR UPDATE`, [id]);
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');
      const next = PRINT_NEXT[order.status];
      if (!next) throw new ConflictException('Buyurtma allaqaçon yetkazilgan.');
      await manager.query(`UPDATE bf_print_orders SET status = $2 WHERE id = $1`, [id, next]);
      return { status: next };
    });
  }

  /** Tipografiya yetkazgan kitoblarni omborga qabul qilish. */
  async receivePrintOrder(id: number, dto: ReceiveDto = {}) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [order] = await manager.query(`SELECT status, received_at, ${num('TP', 'bf_print_orders')} AS number FROM bf_print_orders WHERE id = $1 FOR UPDATE`, [id]);
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');
      if (order.status !== 'delivered') throw new ConflictException('Naşriyot hali yetkazganini tasdiqlamagan.');
      if (order.received_at) throw new ConflictException('Bu buyurtma allaqaçon qabul qilingan.');
      const sent: SentLine[] = await manager.query(`SELECT book_id, quantity FROM bf_print_order_lines WHERE print_order_id = $1 ORDER BY book_id`, [id]);
      const counted = this.count(sent, dto);
      await manager.query(`UPDATE bf_print_orders SET received_at = now(), receive_note = $2 WHERE id = $1`, [id, (dto.note ?? '').trim()]);
      for (const line of counted.lines) {
        await manager.query(`UPDATE bf_print_order_lines SET received_quantity = $3 WHERE print_order_id = $1 AND book_id = $2`, [id, line.bookId, line.got]);
        await this.move(manager, WAREHOUSE, line.bookId, line.got, 'print_in', `${order.number} · naşriyotdan keldi${line.got < line.sent ? ` (kamomad ${line.sent - line.got})` : ''}`);
      }
      return { ok: true, shortage: counted.shortage };
    });
  }

  /** Inventarizatsiya bo'yicha qoldiqni to'g'rilash. */
  async adjustStock(dto: AdjustStockDto) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      if (dto.locationId !== WAREHOUSE && !(await this.branchNames(manager)).some((branch) => branch.id === dto.locationId)) {
        throw new BadRequestException('Joy topilmadi.');
      }
      const bookId = Number(dto.bookId);
      await this.cleanLines(manager, [{ bookId: dto.bookId, quantity: 1 }]);
      const delta = dto.quantity - (await this.stockOf(manager, dto.locationId, bookId));
      if (delta === 0) throw new BadRequestException('Qoldiq özgarmadi.');
      await this.move(manager, dto.locationId, bookId, delta, 'adjust', (dto.note ?? '').trim() || 'Inventarizatsiya');
      return { ok: true };
    });
  }

  async setPaymentTermDays(days: number) {
    await this.dataSource.query(
      `INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
      [TERM_KEY, String(days)],
    );
    return { days };
  }
}

