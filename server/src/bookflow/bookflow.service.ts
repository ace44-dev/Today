import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import type {
  AdjustStockDto, CreatePrintOrderDto, CreateRequestDto, HandOutDto, LineDto, ShipRequestDto,
} from './bookflow.dto.js';

export const WAREHOUSE = 'warehouse';
const PRINT_NEXT: Record<string, string> = { new: 'preparing', preparing: 'ready', ready: 'delivering', delivering: 'delivered' };
const TERM_KEY = 'bookflow.paymentTermDays';
const COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a'];

type Actor = { sub: number; role: string };

/** Filial nomidan barqaror identifikator (klientdagi `branchId`). */
export const branchSlug = (name: string) =>
  name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'filial';

const num = (prefix: string, alias: string) => `'${prefix}-' || extract(year FROM ${alias}.created_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(${alias}.id::text, 4, '0')`;

@Injectable()
export class BookflowService {
  constructor(private readonly dataSource: DataSource) {}

  // ---- Yordamchilar ----

  private async branchNames(manager: EntityManager | DataSource = this.dataSource): Promise<{ id: string; name: string }[]> {
    const rows: { name: string }[] = await manager.query(
      `SELECT name FROM (
         SELECT DISTINCT btrim(branch_name) AS name FROM users WHERE role = 'branch' AND branch_name IS NOT NULL AND btrim(branch_name) <> ''
         UNION SELECT DISTINCT branch_name FROM bf_requests) t
       ORDER BY name`,
    );
    const seen = new Map<string, string>();
    for (const row of rows) if (!seen.has(branchSlug(row.name))) seen.set(branchSlug(row.name), row.name);
    return [...seen].map(([id, name]) => ({ id, name }));
  }

  /** Filial xodimi faqat o'z filiali bilan ishlaydi. */
  private async ownBranch(actor: Actor): Promise<string | null> {
    if (actor.role !== 'branch') return null;
    const [user] = await this.dataSource.query(`SELECT branch_name FROM users WHERE id = $1`, [actor.sub]);
    const name = (user?.branch_name ?? '').trim();
    if (!name) throw new ForbiddenException('Hisobingizga filial biriktirilmagan.');
    return branchSlug(name);
  }

  private async assertBranch(actor: Actor, branchId: string) {
    const own = await this.ownBranch(actor);
    if (own !== null && own !== branchId) throw new ForbiddenException('Bu filial sizga tegishli emas.');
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

  private async titleOf(manager: EntityManager, bookId: number): Promise<string> {
    const [row] = await manager.query(`SELECT title FROM books WHERE id = $1`, [bookId]);
    return row?.title ?? 'Kitob';
  }

  /** Bir xil kitoblarni birlashtiradi va katalogda borligini tekshiradi. */
  private async cleanLines(manager: EntityManager, lines: LineDto[]): Promise<{ bookId: number; quantity: number }[]> {
    const merged = new Map<number, number>();
    for (const line of lines) {
      const bookId = Number(line.bookId);
      const quantity = Math.floor(Number(line.quantity));
      if (!Number.isFinite(quantity) || quantity <= 0) continue;
      merged.set(bookId, (merged.get(bookId) ?? 0) + quantity);
    }
    if (merged.size === 0) throw new BadRequestException('Kamida bitta kitob va soni kerak.');
    const found: { id: number }[] = await manager.query(`SELECT id FROM books WHERE id = ANY($1::int[])`, [[...merged.keys()]]);
    if (found.length !== merged.size) throw new BadRequestException('Kitob katalogda topilmadi.');
    return [...merged].map(([bookId, quantity]) => ({ bookId, quantity }));
  }

  // ---- Holat (o'qish) ----

  async state(actor: Actor) {
    const own = await this.ownBranch(actor);
    const scope = own !== null;
    const p = scope ? [own] : [];
    const branchFilter = (column: string) => (scope ? `WHERE ${column} = $1` : '');

    const books = await this.dataSource.query(`SELECT id::text AS id, title, COALESCE(NULLIF(btrim(category), ''), 'Kitob') AS category, price::float8 AS price FROM books ORDER BY title`);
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
              s.received_at AS "receivedAt", s.paid_at AS "paidAt",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'quantity', l.quantity, 'unitPrice', l.unit_price::float8) ORDER BY l.book_id) FROM bf_shipment_lines l WHERE l.shipment_id = s.id), '[]'::json) AS lines
       FROM bf_shipments s ${branchFilter('s.branch_id')} ORDER BY s.shipped_at DESC, s.id DESC`, p);

    const printOrders = await this.dataSource.query(
      `SELECT o.id::text AS id, ${num('TP', 'o')} AS number, o.created_at AS "createdAt", o.status, o.note, o.received_at AS "receivedAt",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'quantity', l.quantity) ORDER BY l.book_id) FROM bf_print_order_lines l WHERE l.print_order_id = o.id), '[]'::json) AS lines,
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
      books: books.map((book: { id: string; title: string; category: string; price: number }) => ({
        ...book,
        cover: book.title.toUpperCase().slice(0, 28),
        coverColor: COLORS[Number(book.id) % COLORS.length],
      })),
      stock, requests, shipments, printOrders, movements, paymentTermDays, seq: 0,
    };
  }

  /** Nashriyot portali uchun: ombor mudirining tipografiya buyurtmalari (kitob nomlari bilan). */
  async printOrdersForPublisher() {
    return this.dataSource.query(
      `SELECT o.id::text AS id, ${num('TP', 'o')} AS number, o.created_at AS "createdAt", o.status, o.note, o.received_at AS "receivedAt",
              COALESCE((SELECT json_agg(json_build_object('bookId', l.book_id::text, 'title', b.title, 'quantity', l.quantity) ORDER BY b.title)
                        FROM bf_print_order_lines l JOIN books b ON b.id = l.book_id WHERE l.print_order_id = o.id), '[]'::json) AS lines,
              COALESCE((SELECT json_agg(r.branch_name ORDER BY r.branch_name) FROM bf_print_order_requests pr
                        JOIN bf_requests r ON r.id = pr.request_id WHERE pr.print_order_id = o.id), '[]'::json) AS "forBranches"
       FROM bf_print_orders o ORDER BY o.created_at DESC, o.id DESC`,
    );
  }

  // ---- Filial ----

  async createRequest(dto: CreateRequestDto, actor: Actor) {
    await this.assertBranch(actor, dto.branchId);
    const branch = (await this.branchNames()).find((item) => item.id === dto.branchId);
    if (!branch) throw new BadRequestException('Filial topilmadi.');
    return this.dataSource.transaction(async (manager) => {
      const lines = await this.cleanLines(manager, dto.lines);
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
      if (!request) throw new NotFoundException('So‘rov topilmadi.');
      await this.assertBranch(actor, request.branch_id);
      if (request.cancelled) throw new ConflictException('So‘rov allaqachon bekor qilingan.');
      const [shipped] = await manager.query(`SELECT 1 FROM bf_shipments WHERE request_id = $1 LIMIT 1`, [id]);
      if (shipped) throw new ConflictException('Kitob yuborilgan so‘rovni bekor qilib bo‘lmaydi.');
      await manager.query(`UPDATE bf_requests SET cancelled = true WHERE id = $1`, [id]);
      return { ok: true };
    });
  }

  async receiveShipment(id: number, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [shipment] = await manager.query(
        `SELECT branch_id, received_at, 'YU-' || extract(year FROM shipped_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(id::text, 4, '0') AS number FROM bf_shipments WHERE id = $1 FOR UPDATE`, [id]);
      if (!shipment) throw new NotFoundException('Yuborma topilmadi.');
      await this.assertBranch(actor, shipment.branch_id);
      if (shipment.received_at) throw new ConflictException('Bu yuborma allaqachon qabul qilingan.');
      await manager.query(`UPDATE bf_shipments SET received_at = now() WHERE id = $1`, [id]);
      const lines: { book_id: number; quantity: number }[] = await manager.query(`SELECT book_id, quantity FROM bf_shipment_lines WHERE shipment_id = $1`, [id]);
      for (const line of lines) await this.move(manager, shipment.branch_id, line.book_id, line.quantity, 'shipment_in', `${shipment.number} · omborxonadan qabul qilindi`);
      return { ok: true };
    });
  }

  /** Filial kitobni o'quvchiga berdi (qoldiq kamayadi, yozuv qoladi). */
  async handOut(dto: HandOutDto, actor: Actor) {
    await this.assertBranch(actor, dto.branchId);
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const bookId = Number(dto.bookId);
      const have = await this.stockOf(manager, dto.branchId, bookId);
      if (dto.quantity > have) throw new BadRequestException(`Filialda faqat ${have} ta bor.`);
      await this.move(manager, dto.branchId, bookId, -dto.quantity, 'handed_out', (dto.note ?? '').trim() || 'O‘quvchiga berildi');
      return { ok: true };
    });
  }

  // ---- Ombor mudiri ----

  /** Omborda bor kitobni so'rovga yuboradi (tipografiyasiz). */
  async shipRequest(id: number, dto: ShipRequestDto) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [request] = await manager.query(`SELECT id, branch_id, cancelled, ${num('SO', 'bf_requests')} AS number FROM bf_requests WHERE id = $1 FOR UPDATE`, [id]);
      if (!request || request.cancelled) throw new NotFoundException('So‘rov topilmadi.');
      const lines = await this.cleanLines(manager, dto.lines);
      const outstanding: { book_id: number; qty: number }[] = await manager.query(
        `SELECT l.book_id, l.quantity - COALESCE((SELECT SUM(sl.quantity) FROM bf_shipment_lines sl JOIN bf_shipments s ON s.id = sl.shipment_id
                                                 WHERE s.request_id = l.request_id AND sl.book_id = l.book_id), 0) AS qty
         FROM bf_request_lines l WHERE l.request_id = $1`, [id]);
      for (const line of lines) {
        const title = await this.titleOf(manager, line.bookId);
        const need = Number(outstanding.find((item) => item.book_id === line.bookId)?.qty ?? 0);
        if (line.quantity > need) throw new BadRequestException(`“${title}”: so‘ralganidan ko‘p yuborib bo‘lmaydi (qolgan ${need} ta).`);
        const have = await this.stockOf(manager, WAREHOUSE, line.bookId);
        if (line.quantity > have) throw new BadRequestException(`“${title}”: omborda yetarli emas (${have} ta bor).`);
      }
      const [shipment] = await manager.query(
        `INSERT INTO bf_shipments (request_id, branch_id, due_date) VALUES ($1, $2, $3::date)
         RETURNING id, 'YU-' || extract(year FROM shipped_at AT TIME ZONE 'Asia/Tashkent')::int || '-' || lpad(id::text, 4, '0') AS number`,
        [id, request.branch_id, dto.dueDate]);
      for (const line of lines) {
        await manager.query(
          `INSERT INTO bf_shipment_lines (shipment_id, book_id, quantity, unit_price) SELECT $1, $2, $3, price FROM books WHERE id = $2`,
          [shipment.id, line.bookId, line.quantity]);
        await this.move(manager, WAREHOUSE, line.bookId, -line.quantity, 'shipment_out', `${shipment.number} · ${request.number} so‘rovi`);
      }
      return { id: String(shipment.id) };
    });
  }

  async setShipmentPaid(id: number, paid: boolean) {
    const rows = await this.dataSource.query(`UPDATE bf_shipments SET paid_at = ${paid ? 'now()' : 'NULL'} WHERE id = $1 RETURNING id`, [id]);
    if (!(Array.isArray(rows[0]) ? rows[0].length : rows.length)) throw new NotFoundException('Yuborma topilmadi.');
    return { ok: true };
  }

  /** Yetmagan kitoblarni tipografiyaga buyurtma qiladi (so'rovga bog'lanishi mumkin). */
  async createPrintOrder(dto: CreatePrintOrderDto, actor: Actor) {
    return this.dataSource.transaction(async (manager) => {
      const lines = await this.cleanLines(manager, dto.lines);
      const requestIds = [...new Set(dto.requestIds)];
      if (requestIds.length) {
        const found: { id: number }[] = await manager.query(`SELECT id FROM bf_requests WHERE id = ANY($1::int[])`, [requestIds]);
        if (found.length !== requestIds.length) throw new BadRequestException('So‘rov topilmadi.');
      }
      const [order] = await manager.query(`INSERT INTO bf_print_orders (note, created_by) VALUES ($1, $2) RETURNING id`, [(dto.note ?? '').trim(), actor.sub]);
      for (const line of lines) await manager.query(`INSERT INTO bf_print_order_lines (print_order_id, book_id, quantity) VALUES ($1, $2, $3)`, [order.id, line.bookId, line.quantity]);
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
      if (!next) throw new ConflictException('Buyurtma allaqachon yetkazilgan.');
      await manager.query(`UPDATE bf_print_orders SET status = $2 WHERE id = $1`, [id, next]);
      return { status: next };
    });
  }

  /** Tipografiya yetkazgan kitoblarni omborga qabul qilish. */
  async receivePrintOrder(id: number) {
    return this.dataSource.transaction(async (manager) => {
      await this.lock(manager);
      const [order] = await manager.query(`SELECT status, received_at, ${num('TP', 'bf_print_orders')} AS number FROM bf_print_orders WHERE id = $1 FOR UPDATE`, [id]);
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');
      if (order.status !== 'delivered') throw new ConflictException('Tipografiya hali yetkazganini tasdiqlamagan.');
      if (order.received_at) throw new ConflictException('Bu buyurtma allaqachon qabul qilingan.');
      await manager.query(`UPDATE bf_print_orders SET received_at = now() WHERE id = $1`, [id]);
      const lines: { book_id: number; quantity: number }[] = await manager.query(`SELECT book_id, quantity FROM bf_print_order_lines WHERE print_order_id = $1`, [id]);
      for (const line of lines) await this.move(manager, WAREHOUSE, line.book_id, line.quantity, 'print_in', `${order.number} · tipografiyadan keldi`);
      return { ok: true };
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
      if (delta === 0) throw new BadRequestException('Qoldiq o‘zgarmadi.');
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

