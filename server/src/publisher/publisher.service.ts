import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { BooksService } from '../books/books.service.js';
import type { OrderStatus } from '../books/dto/books.dto.js';
import {
  PORTAL_STAGES,
  type PortalBookDto,
  type PortalPaymentDto,
  type PortalPaymentUpdateDto,
  type PortalStage,
} from './publisher.dto.js';

const COVER_COLORS = ['#315b52', '#bd623f', '#536b8c', '#b58a40', '#59734e', '#657997', '#8c5e61', '#63848a'];

/** Backend holati -> portal bosqichi. Bekor qilingan buyurtmalar portalda ko'rinmaydi. */
function stageOf(status: OrderStatus): PortalStage | null {
  switch (status) {
    case 'new':
      return 'new';
    case 'accepted':
    case 'printing':
      return 'preparing';
    case 'ready':
      return 'ready';
    case 'delivering':
      return 'delivering';
    case 'delivered':
      return 'delivered';
    default:
      return null;
  }
}

/** Bir bosqich oldinga/orqaga: qaysi backend holatlar ketma-ketligi orqali o'tiladi. */
function pathFor(current: OrderStatus, target: PortalStage): OrderStatus[] {
  switch (target) {
    case 'preparing':
      // new -> tayyorlash boshlandi (qabul + bosish); ready dan orqaga -> bosish
      return current === 'new' ? ['accepted', 'printing'] : ['printing'];
    case 'new':
      return ['new'];
    case 'ready':
      return current === 'accepted' ? ['printing', 'ready'] : ['ready'];
    case 'delivering':
      return ['delivering'];
    case 'delivered':
      return ['delivered'];
  }
}

interface OrderRow {
  id: number;
  status: OrderStatus;
  note: string;
  created_at: Date;
  customer_name: string;
  customer_phone: string;
  branch: string;
  paid: number;
  created_by_name: string | null;
  lines: { bookId: string; title: string; unitPrice: number; quantity: number }[];
}

const ORDER_SQL = `
  SELECT o.id, o.status, o.note, o.created_at, o.customer_name, o.customer_phone,
         o.branch, o.paid_amount::float8 AS paid, u.full_name AS created_by_name,
         COALESCE((
           SELECT json_agg(json_build_object(
                    'bookId', i.book_id::text,
                    'title', b.title,
                    'unitPrice', COALESCE(i.unit_price, b.price, 0)::float8,
                    'quantity', i.quantity) ORDER BY i.id)
           FROM book_order_items i JOIN books b ON b.id = i.book_id
           WHERE i.order_id = o.id
         ), '[]'::json) AS lines
  FROM book_orders o
  LEFT JOIN users u ON u.id = o.created_by`;

@Injectable()
export class PublisherService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly booksService: BooksService,
  ) {}

  // ---- Buyurtmalar ----

  private mapOrder(row: OrderRow, centerName: string) {
    const stage = stageOf(row.status);
    return {
      id: row.id,
      number: `ORD-${new Date(row.created_at).getFullYear()}-${String(row.id).padStart(4, '0')}`,
      studentName: row.customer_name || row.created_by_name || 'Markaz buyurtmasi',
      phone: row.customer_phone,
      branch: row.branch || centerName,
      createdAt: new Date(row.created_at).toISOString(),
      status: stage ?? 'new',
      paid: row.paid,
      lines: row.lines,
      ...(row.note ? { note: row.note } : {}),
    };
  }

  async orders() {
    const [rows, centerName] = await Promise.all([
      this.dataSource.query(
        `${ORDER_SQL} WHERE o.status <> 'cancelled' ORDER BY o.created_at DESC, o.id DESC LIMIT 1000`,
      ) as Promise<OrderRow[]>,
      this.booksService.defaultBranch(),
    ]);
    return rows.map((row) => this.mapOrder(row, centerName));
  }

  /**
   * Portal bosqichini bir pog'ona oldinga yoki orqaga (undo) o'zgartiradi.
   * Har bir ichki holat o'zgarishi buyurtma tarixiga yoziladi.
   */
  async setStatus(id: number, target: PortalStage, userId: number, role?: string) {
    await this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(
        `SELECT status FROM book_orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');

      const current = order.status as OrderStatus;
      const currentStage = stageOf(current);
      if (!currentStage) {
        throw new BadRequestException('Bekor qilingan buyurtma bosqichini o‘zgartirib bo‘lmaydi.');
      }
      if (currentStage === target) return;

      // "Yetkazib berildi"ni nashriyot o'zi belgilamaydi: uni markaz (qabul qilgan tomon) tasdiqlaydi.
      if (role === 'publisher' && (target === 'delivered' || currentStage === 'delivered')) {
        throw new ForbiddenException('Yetkazilganini markaz qabul qilganda tasdiqlaydi.');
      }

      const diff = PORTAL_STAGES.indexOf(target) - PORTAL_STAGES.indexOf(currentStage);
      if (Math.abs(diff) !== 1) {
        throw new BadRequestException('Buyurtma bosqichini faqat bir pog‘ona o‘zgartirish mumkin.');
      }

      // Tayyorlash boshlanganda katalog narxi qayd etilmagan qatorlarga yoziladi.
      if (currentStage === 'new' && target === 'preparing') {
        await manager.query(
          `UPDATE book_order_items i SET unit_price = b.price
           FROM books b
           WHERE b.id = i.book_id AND i.order_id = $1
             AND i.unit_price IS NULL AND b.price IS NOT NULL`,
          [id],
        );
      }

      const note = diff > 0 ? 'Nashriyot portali' : 'Bosqich qaytarildi (nashriyot portali)';
      for (const status of pathFor(current, target)) {
        await manager.query(
          `UPDATE book_orders SET status = $2, updated_at = now() WHERE id = $1`,
          [id, status],
        );
        await manager.query(
          `INSERT INTO book_order_events (order_id, status, note, user_id)
           VALUES ($1, $2, $3, $4)`,
          [id, status, note, userId],
        );
      }
    });

    const [row] = (await this.dataSource.query(`${ORDER_SQL} WHERE o.id = $1`, [id])) as OrderRow[];
    return this.mapOrder(row, await this.booksService.defaultBranch());
  }

  // ---- Kitoblar (katalog; admin paneldagi "Kitoblar" bilan bitta jadval) ----

  private mapBook(row: {
    id: number;
    title: string;
    category: string;
    price: number | null;
    is_active: boolean;
    cover_text: string;
    cover_color: string;
    cover_image: string | null;
    cost_price: number | null;
  }) {
    return {
      id: String(row.id),
      title: row.title,
      category: row.category,
      price: row.price ?? 0,
      ...(row.cost_price !== null && row.cost_price !== undefined ? { costPrice: row.cost_price } : {}),
      active: row.is_active,
      cover: row.cover_text || row.title.toLocaleUpperCase('uz-UZ'),
      coverColor: row.cover_color || COVER_COLORS[row.id % COVER_COLORS.length],
      ...(row.cover_image ? { coverImage: row.cover_image } : {}),
    };
  }

  private readonly BOOK_SQL = `
    SELECT id, title, category, price::float8 AS price, is_active,
           cover_text, cover_color, cover_image, cost_price::float8 AS cost_price
    FROM books`;

  async books() {
    const rows = await this.dataSource.query(
      `${this.BOOK_SQL} ORDER BY id DESC`,
    );
    return rows.map((row: Parameters<PublisherService['mapBook']>[0]) => this.mapBook(row));
  }

  async createBook(dto: PortalBookDto) {
    const rows = await this.dataSource.query(
      `INSERT INTO books (title, category, price, is_active, cover_text, cover_color, cover_image, cost_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        dto.title.trim(),
        dto.category?.trim() ?? '',
        dto.price,
        dto.active ?? true,
        dto.cover?.trim() ?? '',
        dto.coverColor ?? '',
        dto.coverImage ?? null,
        dto.costPrice ?? null,
      ],
    );
    return this.findBook(rows[0].id);
  }

  async updateBook(id: number, dto: PortalBookDto) {
    const [current] = await this.dataSource.query(`SELECT id FROM books WHERE id = $1`, [id]);
    if (!current) throw new NotFoundException('Kitob topilmadi.');
    await this.dataSource.query(
      `UPDATE books
       SET title = $2, category = $3, price = $4, is_active = $5,
           cover_text = $6, cover_color = $7,
           cover_image = COALESCE($8, cover_image),
           cost_price = $9
       WHERE id = $1`,
      [
        id,
        dto.title.trim(),
        dto.category?.trim() ?? '',
        dto.price,
        dto.active ?? true,
        dto.cover?.trim() ?? '',
        dto.coverColor ?? '',
        dto.coverImage ?? null,
        dto.costPrice ?? null,
      ],
    );
    return this.findBook(id);
  }

  private async findBook(id: number) {
    const [row] = await this.dataSource.query(`${this.BOOK_SQL} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('Kitob topilmadi.');
    return this.mapBook(row);
  }

  // ---- Hisob-kitob (filiallar kesimida to'lovlar jurnali) ----

  private readonly PAYMENT_SQL = `
    SELECT id::text AS id, branch, paid_at::text AS date,
           amount::float8 AS amount, note, order_id AS "orderId"
    FROM book_payments`;

  async payments() {
    return this.dataSource.query(`${this.PAYMENT_SQL} ORDER BY paid_at DESC, id DESC LIMIT 1000`);
  }

  private round2(value: number) {
    return Math.round(value * 100) / 100;
  }

  /**
   * To'lovni buyurtmalarga taqsimlaydi: avval `orderId` (berilgan bo'lsa), keyin
   * filialning eng eski to'lanmagan buyurtmalari. Qolgan summa avans bo'lib jurnalda turadi.
   */
  private async allocate(manager: EntityManager, paymentId: number, branch: string, amount: number, orderId?: number) {
    const centerName = await this.booksService.defaultBranch();
    const open: { id: number; total: number; paid: number }[] = await manager.query(
      `SELECT o.id, t.total::float8 AS total, o.paid_amount::float8 AS paid
       FROM book_orders o
       JOIN (
         SELECT order_id, SUM(quantity * unit_price) AS total
         FROM book_order_items GROUP BY order_id
         HAVING COUNT(*) FILTER (WHERE unit_price IS NULL) = 0
       ) t ON t.order_id = o.id
       WHERE o.status <> 'cancelled'
         AND COALESCE(NULLIF(o.branch, ''), $2) = $1
         AND t.total > o.paid_amount
       ORDER BY (o.id = $3) DESC, o.created_at, o.id
       FOR UPDATE OF o`,
      [branch, centerName, orderId ?? 0],
    );
    if (orderId && !open.some((order) => order.id === orderId)) {
      throw new BadRequestException('Bu buyurtma bo‘yicha qarz yo‘q yoki u boshqa filialga tegishli.');
    }

    let remaining = amount;
    for (const order of open) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, this.round2(order.total - order.paid));
      await manager.query(`UPDATE book_orders SET paid_amount = paid_amount + $2, updated_at = now() WHERE id = $1`, [order.id, take]);
      await manager.query(`INSERT INTO book_payment_allocations (payment_id, order_id, amount) VALUES ($1, $2, $3)`, [paymentId, order.id, take]);
      remaining = this.round2(remaining - take);
    }
  }

  /** To'lov ta'sirini buyurtmalardan qaytaradi (tahrirlash/o'chirish uchun). */
  private async release(manager: EntityManager, paymentId: number, branch: string, amount: number) {
    const allocations: { order_id: number; amount: number }[] = await manager.query(
      `SELECT order_id, amount::float8 AS amount FROM book_payment_allocations WHERE payment_id = $1`,
      [paymentId],
    );
    if (allocations.length > 0) {
      for (const item of allocations) {
        await manager.query(`UPDATE book_orders SET paid_amount = GREATEST(paid_amount - $2, 0), updated_at = now() WHERE id = $1`, [item.order_id, item.amount]);
      }
      await manager.query(`DELETE FROM book_payment_allocations WHERE payment_id = $1`, [paymentId]);
      return;
    }

    // Taqsimot yozilmagan eski to'lov: filialning eng yangi to'langan buyurtmalaridan qaytariladi.
    const centerName = await this.booksService.defaultBranch();
    const paidOrders: { id: number; paid: number }[] = await manager.query(
      `SELECT id, paid_amount::float8 AS paid FROM book_orders
       WHERE paid_amount > 0 AND COALESCE(NULLIF(branch, ''), $2) = $1
       ORDER BY created_at DESC, id DESC FOR UPDATE`,
      [branch, centerName],
    );
    let remaining = amount;
    for (const order of paidOrders) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, order.paid);
      await manager.query(`UPDATE book_orders SET paid_amount = paid_amount - $2, updated_at = now() WHERE id = $1`, [order.id, take]);
      remaining = this.round2(remaining - take);
    }
  }

  async addPayment(dto: PortalPaymentDto, userId: number) {
    const branch = dto.branch.trim();
    const id = await this.dataSource.transaction(async (manager) => {
      const [payment] = await manager.query(
        `INSERT INTO book_payments (branch, amount, paid_at, note, order_id, created_by)
         VALUES ($1, $2, COALESCE($3::date, current_date), $4, $5, $6) RETURNING id`,
        [branch, dto.amount, dto.date ?? null, dto.note?.trim() || 'Qo‘lda kiritilgan to‘lov', dto.orderId ?? null, userId],
      );
      await this.allocate(manager, payment.id, branch, dto.amount, dto.orderId);
      return payment.id as number;
    });
    return this.findPayment(id);
  }

  async updatePayment(id: number, dto: PortalPaymentUpdateDto) {
    await this.dataSource.transaction(async (manager) => {
      const [payment] = await manager.query(`SELECT id, branch, amount::float8 AS amount FROM book_payments WHERE id = $1 FOR UPDATE`, [id]);
      if (!payment) throw new NotFoundException('To‘lov topilmadi.');
      await this.release(manager, id, payment.branch, payment.amount);
      await manager.query(
        `UPDATE book_payments
         SET amount = $2, paid_at = COALESCE($3::date, paid_at), note = COALESCE($4, note), order_id = $5
         WHERE id = $1`,
        [id, dto.amount, dto.date ?? null, dto.note?.trim() || null, dto.orderId ?? null],
      );
      await this.allocate(manager, id, payment.branch, dto.amount, dto.orderId);
    });
    return this.findPayment(id);
  }

  async removePayment(id: number) {
    await this.dataSource.transaction(async (manager) => {
      const [payment] = await manager.query(`SELECT id, branch, amount::float8 AS amount FROM book_payments WHERE id = $1 FOR UPDATE`, [id]);
      if (!payment) throw new NotFoundException('To‘lov topilmadi.');
      await this.release(manager, id, payment.branch, payment.amount);
      await manager.query(`DELETE FROM book_payments WHERE id = $1`, [id]);
    });
    return { ok: true };
  }

  private async findPayment(id: number) {
    const [row] = await this.dataSource.query(`${this.PAYMENT_SQL} WHERE id = $1`, [id]);
    if (!row) throw new NotFoundException('To‘lov topilmadi.');
    return row;
  }
}
