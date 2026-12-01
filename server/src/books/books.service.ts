import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { StaffRole } from '../auth/roles.js';
import { returnedRows } from '../common/returned-rows.js';
import {
  type ChangeStatusDto,
  type CreateBookDto,
  type CreateOrderDto,
  ORDER_STATUSES,
  type OrderStatus,
  type PaymentDto,
  type PricingDto,
  type UpdateBookDto,
} from './dto/books.dto.js';

/** Qaysi holatdan qaysi holatga o'tish mumkin. */
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['accepted', 'cancelled'],
  accepted: ['printing', 'cancelled'],
  printing: ['ready'],
  ready: ['delivered'],
  delivered: [],
  cancelled: [],
};

/** Qaysi rol qaysi holatga o'tkaza oladi. */
const ROLE_TARGETS: Record<StaffRole, OrderStatus[]> = {
  admin: [...ORDER_STATUSES],
  manager: ['cancelled', 'delivered'],
  typography: ['accepted', 'printing', 'ready', 'delivered'],
  examiner: [],
};

const ORDER_SELECT = `
  SELECT o.id, o.status, o.due_date::text AS "dueDate", o.note,
         o.paid_amount::float8 AS "paidAmount",
         o.created_at AS "createdAt", o.updated_at AS "updatedAt",
         u.full_name AS "createdByName",
         COALESCE(t.items, 0)::int AS "itemCount",
         COALESCE(t.quantity, 0)::int AS "totalQuantity",
         COALESCE(t.total, 0)::float8 AS "total",
         COALESCE(t.unpriced, 0)::int AS "unpricedItems",
         CASE
           WHEN COALESCE(t.total, 0) > 0 AND o.paid_amount >= t.total THEN 'paid'
           WHEN o.paid_amount > 0 THEN 'partial'
           ELSE 'unpaid'
         END AS "paymentStatus"
  FROM book_orders o
  LEFT JOIN users u ON u.id = o.created_by
  LEFT JOIN (
    SELECT order_id, COUNT(*) AS items, SUM(quantity) AS quantity,
           SUM(quantity * unit_price) AS total,
           COUNT(*) FILTER (WHERE unit_price IS NULL) AS unpriced
    FROM book_order_items GROUP BY order_id
  ) t ON t.order_id = o.id`;

@Injectable()
export class BooksService {
  constructor(private readonly dataSource: DataSource) {}

  // ---- Katalog ----

  listBooks() {
    return this.dataSource.query(
      `SELECT id, title, subject, grade, pages, description,
              is_active AS "isActive", created_at AS "createdAt"
       FROM books ORDER BY is_active DESC, title`,
    );
  }

  async createBook(dto: CreateBookDto) {
    const rows = await this.dataSource.query(
      `INSERT INTO books (title, subject, grade, pages, description)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, subject, grade, pages, description,
                 is_active AS "isActive", created_at AS "createdAt"`,
      [
        dto.title.trim(),
        dto.subject?.trim() ?? '',
        dto.grade?.trim() ?? '',
        dto.pages ?? null,
        dto.description?.trim() ?? '',
      ],
    );
    return rows[0];
  }

  async updateBook(id: number, dto: UpdateBookDto) {
    const [current] = await this.dataSource.query(
      `SELECT * FROM books WHERE id = $1`,
      [id],
    );
    if (!current) throw new NotFoundException('Kitob topilmadi.');

    const rows = returnedRows<Record<string, unknown>>(await this.dataSource.query(
      `UPDATE books
       SET title = $2, subject = $3, grade = $4, pages = $5,
           description = $6, is_active = $7
       WHERE id = $1
       RETURNING id, title, subject, grade, pages, description,
                 is_active AS "isActive", created_at AS "createdAt"`,
      [
        id,
        dto.title?.trim() ?? current.title,
        dto.subject?.trim() ?? current.subject,
        dto.grade?.trim() ?? current.grade,
        dto.pages === undefined ? current.pages : dto.pages,
        dto.description?.trim() ?? current.description,
        dto.isActive ?? current.is_active,
      ],
    ));
    return rows[0];
  }

  // ---- Buyurtmalar ----

  listOrders(status?: string) {
    if (status) {
      return this.dataSource.query(
        `${ORDER_SELECT} WHERE o.status = $1 ORDER BY o.created_at DESC LIMIT 500`,
        [status],
      );
    }
    return this.dataSource.query(
      `${ORDER_SELECT} ORDER BY o.created_at DESC LIMIT 500`,
    );
  }

  async findOrder(id: number) {
    const [order] = await this.dataSource.query(
      `${ORDER_SELECT} WHERE o.id = $1`,
      [id],
    );
    if (!order) throw new NotFoundException('Buyurtma topilmadi.');

    const items = await this.dataSource.query(
      `SELECT i.id, i.book_id AS "bookId", b.title, b.subject, b.grade,
              i.quantity, i.unit_price::float8 AS "unitPrice"
       FROM book_order_items i JOIN books b ON b.id = i.book_id
       WHERE i.order_id = $1 ORDER BY i.id`,
      [id],
    );
    const events = await this.dataSource.query(
      `SELECT e.id, e.status, e.note, e.created_at AS "createdAt",
              u.full_name AS "userName"
       FROM book_order_events e LEFT JOIN users u ON u.id = e.user_id
       WHERE e.order_id = $1 ORDER BY e.id`,
      [id],
    );
    return { ...order, items, events };
  }

  async createOrder(dto: CreateOrderDto, userId: number) {
    const bookIds = [...new Set(dto.items.map((item) => item.bookId))];
    if (bookIds.length !== dto.items.length) {
      throw new BadRequestException('Bir kitob buyurtmada faqat bir marta bo‘lishi kerak.');
    }

    const orderId = await this.dataSource.transaction(async (manager) => {
      const books = await manager.query(
        `SELECT id FROM books WHERE id = ANY($1::int[]) AND is_active = true`,
        [bookIds],
      );
      if (books.length !== bookIds.length) {
        throw new BadRequestException('Tanlangan kitoblardan biri topilmadi yoki faol emas.');
      }

      const [order] = await manager.query(
        `INSERT INTO book_orders (due_date, note, created_by)
         VALUES ($1, $2, $3) RETURNING id`,
        [dto.dueDate ?? null, dto.note?.trim() ?? '', userId],
      );

      for (const item of dto.items) {
        await manager.query(
          `INSERT INTO book_order_items (order_id, book_id, quantity)
           VALUES ($1, $2, $3)`,
          [order.id, item.bookId, item.quantity],
        );
      }

      await manager.query(
        `INSERT INTO book_order_events (order_id, status, note, user_id)
         VALUES ($1, 'new', 'Buyurtma berildi', $2)`,
        [order.id, userId],
      );
      return order.id as number;
    });

    return this.findOrder(orderId);
  }

  async changeStatus(
    id: number,
    dto: ChangeStatusDto,
    user: { id: number; role: StaffRole },
  ) {
    await this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(
        `SELECT status FROM book_orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');

      if (!TRANSITIONS[order.status as OrderStatus].includes(dto.status)) {
        throw new BadRequestException(
          'Buyurtmani bu holatdan tanlangan holatga o‘tkazib bo‘lmaydi.',
        );
      }
      if (!ROLE_TARGETS[user.role].includes(dto.status)) {
        throw new ForbiddenException('Bu holatga o‘tkazish huquqingiz yo‘q.');
      }

      await manager.query(
        `UPDATE book_orders SET status = $2, updated_at = now() WHERE id = $1`,
        [id, dto.status],
      );
      await manager.query(
        `INSERT INTO book_order_events (order_id, status, note, user_id)
         VALUES ($1, $2, $3, $4)`,
        [id, dto.status, dto.note?.trim() ?? '', user.id],
      );
    });
    return this.findOrder(id);
  }

  async setPricing(id: number, dto: PricingDto) {
    await this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(
        `SELECT status FROM book_orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');
      if (order.status === 'delivered' || order.status === 'cancelled') {
        throw new BadRequestException('Yakunlangan buyurtma narxini o‘zgartirib bo‘lmaydi.');
      }

      for (const item of dto.items) {
        const updated = await manager.query(
          `UPDATE book_order_items SET unit_price = $3
           WHERE id = $1 AND order_id = $2 RETURNING id`,
          [item.itemId, id, item.unitPrice],
        );
        if (!returnedRows(updated)[0]) {
          throw new BadRequestException('Buyurtmada bunday kitob qatori yo‘q.');
        }
      }

      // Narx kamaysa, to'langan summa jami summadan oshib ketmasin.
      const [{ total }] = await manager.query(
        `SELECT COALESCE(SUM(quantity * unit_price), 0)::float8 AS total
         FROM book_order_items WHERE order_id = $1`,
        [id],
      );
      await manager.query(
        `UPDATE book_orders
         SET paid_amount = LEAST(paid_amount, $2), updated_at = now()
         WHERE id = $1`,
        [id, total],
      );
    });
    return this.findOrder(id);
  }

  async setPayment(id: number, dto: PaymentDto) {
    const order = await this.findOrder(id);
    if (order.status === 'cancelled') {
      throw new BadRequestException('Bekor qilingan buyurtmaga to‘lov kiritib bo‘lmaydi.');
    }
    if (order.unpricedItems > 0) {
      throw new BadRequestException('To‘lovdan oldin barcha kitoblar narxi kiritilishi kerak.');
    }
    if (dto.paidAmount > order.total) {
      throw new BadRequestException('To‘langan summa jami summadan oshib ketdi.');
    }

    await this.dataSource.query(
      `UPDATE book_orders SET paid_amount = $2, updated_at = now() WHERE id = $1`,
      [id, dto.paidAmount],
    );
    return this.findOrder(id);
  }
}
