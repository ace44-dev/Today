import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AppRole } from '../auth/roles.js';
import { likeTerm, queryPaged, WhereBuilder, type PageParams } from '../common/pagination.js';
import { returnedRows } from '../common/returned-rows.js';
import { UploadsService } from '../uploads/uploads.service.js';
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
export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['accepted', 'cancelled'],
  accepted: ['printing', 'cancelled'],
  printing: ['ready'],
  ready: ['delivering', 'delivered'],
  delivering: ['delivered'],
  delivered: [],
  cancelled: [],
};

/** Qaysi rol qaysi holatga o'tkaza oladi. */
export const ROLE_TARGETS: Record<AppRole, OrderStatus[]> = {
  superadmin: [...ORDER_STATUSES],
  manager: ['cancelled', 'delivered'],
  // "Yetkazildi"ni nashriyot emas, qabul qilgan markaz (manager/ombor/filial) tasdiqlaydi.
  publisher: ['accepted', 'printing', 'ready', 'delivering'],
  examiner: [],
  teacher: [],
  student: [],
  author: [],
  // Ombor mudiri va filial xodimi buyurtmani bekor qila oladi va yetkazilganini qabul qiladi
  // (filial faqat o'z buyurtmalarida: `ownerId` bo'yicha cheklanadi).
  warehouse: ['cancelled', 'delivered'],
  branch: ['cancelled', 'delivered'],
  tablet: [],
  yurist: [],
  hr: [],
  accountant: [],
  support_teacher: [],
  head_manager: ['cancelled', 'delivered'],
  chief_accountant: [],
  head_teacher: [],
  sales: [],
  project_manager: [],
};

const DEFAULT_BRANCH = 'Markaz';

const BOOK_SELECT = `
  SELECT id, title, subject, grade, pages, description,
         price::float8 AS price, sale_price::float8 AS "salePrice", category,
         cover_image AS "coverImage", file_url AS "fileUrl",
         is_active AS "isActive", created_at AS "createdAt"
  FROM books`;

const ORDER_SELECT = `
  SELECT o.id, o.status, o.due_date::text AS "dueDate", o.note,
         o.customer_name AS "customerName", o.customer_phone AS "customerPhone",
         o.branch,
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
  constructor(
    private readonly dataSource: DataSource,
    private readonly uploads: UploadsService,
  ) {}

  // ---- Katalog ----

  listBooks(filters: { q?: string; category?: string; active?: boolean; paging?: PageParams | null } = {}) {
    const where = new WhereBuilder()
      .add((p) => `category = ${p}`, filters.category)
      .add((p) => `is_active = ${p}::boolean`, filters.active)
      .add(
        (p) => `(lower(title) LIKE ${p} OR lower(subject) LIKE ${p} OR lower(grade) LIKE ${p})`,
        likeTerm(filters.q),
      );
    return queryPaged(this.dataSource, {
      select: BOOK_SELECT,
      countFrom: 'SELECT COUNT(*)::int AS n FROM books',
      where,
      orderBy: 'is_active DESC, title, id',
      paging: filters.paging ?? null,
    });
  }

  async createBook(dto: CreateBookDto) {
    const rows = await this.dataSource.query(
      `INSERT INTO books (title, subject, grade, pages, description, price, category, cover_image, file_url, sale_price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [
        dto.title.trim(),
        dto.subject?.trim() ?? '',
        dto.grade?.trim() ?? '',
        dto.pages ?? null,
        dto.description?.trim() ?? '',
        dto.price ?? null,
        dto.category?.trim() ?? '',
        dto.coverImage || null,
        dto.fileUrl || null,
        dto.salePrice ?? null,
      ],
    );
    const [book] = await this.dataSource.query(`${BOOK_SELECT} WHERE id = $1`, [rows[0].id]);
    return book;
  }

  async updateBook(id: number, dto: UpdateBookDto) {
    const [current] = await this.dataSource.query(
      `SELECT * FROM books WHERE id = $1`,
      [id],
    );
    if (!current) throw new NotFoundException('Kitob topilmadi.');

    const updated = returnedRows<{ id: number }>(
      await this.dataSource.query(
        `UPDATE books
         SET title = $2, subject = $3, grade = $4, pages = $5,
             description = $6, is_active = $7, price = $8, category = $9,
             cover_image = $10, file_url = $11, sale_price = $12
         WHERE id = $1
         RETURNING id`,
        [
          id,
          dto.title?.trim() ?? current.title,
          dto.subject?.trim() ?? current.subject,
          dto.grade?.trim() ?? current.grade,
          dto.pages === undefined ? current.pages : dto.pages,
          dto.description?.trim() ?? current.description,
          dto.isActive ?? current.is_active,
          dto.price === undefined ? current.price : dto.price,
          dto.category?.trim() ?? current.category,
          dto.coverImage === undefined ? current.cover_image : dto.coverImage || null,
          dto.fileUrl === undefined ? current.file_url : dto.fileUrl || null,
          dto.salePrice === undefined ? current.sale_price : dto.salePrice,
        ],
      ),
    );
    if (!updated[0]) throw new NotFoundException('Kitob topilmadi.');
    const [book] = await this.dataSource.query(`${BOOK_SELECT} WHERE id = $1`, [id]);
    // Almashtirilgan yoki olib tashlangan fayl diskda qolib ketmasin.
    if (current.cover_image !== (book.coverImage ?? null)) await this.uploads.remove(current.cover_image);
    if (current.file_url !== (book.fileUrl ?? null)) await this.uploads.remove(current.file_url);
    return book;
  }

  // ---- Buyurtmalar ----

  listOrders(
    status?: string,
    filters: { q?: string; payment?: string; ownerId?: number; paging?: PageParams | null } = {},
  ) {
    const term = likeTerm(filters.q);
    const where = new WhereBuilder()
      .add((p) => `o.created_by = ${p}`, filters.ownerId)
      .add((p) => `o.status = ${p}`, status === 'active' ? undefined : status);
    if (status === 'active') where.raw("o.status NOT IN ('delivered', 'cancelled')");
    where
      .add(
        (p) =>
          `(lower(o.customer_name) LIKE ${p} OR lower(o.branch) LIKE ${p} OR lower(o.note) LIKE ${p}
            OR o.id::text LIKE ${p})`,
        term,
      )
      .add(
        (p) => `(CASE
          WHEN COALESCE(t.total, 0) > 0 AND o.paid_amount >= t.total THEN 'paid'
          WHEN o.paid_amount > 0 THEN 'partial'
          ELSE 'unpaid' END) = ${p}`,
        filters.payment,
      );
    return queryPaged(this.dataSource, {
      select: ORDER_SELECT,
      countFrom: `SELECT COUNT(*)::int AS n FROM book_orders o
        LEFT JOIN (SELECT order_id, SUM(quantity * unit_price) AS total
                   FROM book_order_items GROUP BY order_id) t ON t.order_id = o.id`,
      where,
      orderBy: 'o.created_at DESC, o.id DESC',
      paging: filters.paging ?? null,
      legacyLimit: 500,
    });
  }

  /** Holatlar bo'yicha buyurtmalar soni (chip hisoblagichlari uchun). */
  async orderCounts(ownerId?: number) {
    const rows: { status: string; count: number }[] = await this.dataSource.query(
      `SELECT status, COUNT(*)::int AS count FROM book_orders
       ${ownerId === undefined ? '' : 'WHERE created_by = $1'} GROUP BY status`,
      ownerId === undefined ? [] : [ownerId],
    );
    const counts: Record<string, number> = { all: 0, active: 0 };
    for (const row of rows) {
      counts[row.status] = row.count;
      counts.all += row.count;
      if (row.status !== 'delivered' && row.status !== 'cancelled') counts.active += row.count;
    }
    return counts;
  }

  /** `ownerId` berilsa (filial xodimi), faqat shu foydalanuvchi bergan buyurtma ko'rinadi. */
  async findOrder(id: number, ownerId?: number) {
    const [order] = await this.dataSource.query(
      `${ORDER_SELECT} WHERE o.id = $1 ${ownerId === undefined ? '' : 'AND o.created_by = $2'}`,
      ownerId === undefined ? [id] : [id, ownerId],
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

  /** Filial berilmasa — markaz nomi (sozlamalardan). */
  async defaultBranch(): Promise<string> {
    const [row] = await this.dataSource.query(
      `SELECT value FROM settings WHERE key = 'centerName'`,
    );
    return row?.value?.trim() || DEFAULT_BRANCH;
  }

  async createOrder(dto: CreateOrderDto, userId: number) {
    const bookIds = [...new Set(dto.items.map((item) => item.bookId))];
    if (bookIds.length !== dto.items.length) {
      throw new BadRequestException('Bir kitob buyurtmada faqat bir marta bölişi kerak.');
    }
    const branch = dto.branch?.trim() || (await this.defaultBranch());

    const orderId = await this.dataSource.transaction(async (manager) => {
      const books = await manager.query(
        `SELECT id FROM books WHERE id = ANY($1::int[]) AND is_active = true`,
        [bookIds],
      );
      if (books.length !== bookIds.length) {
        throw new BadRequestException('Tanlangan kitoblardan biri topilmadi yoki faol emas.');
      }

      const [order] = await manager.query(
        `INSERT INTO book_orders (due_date, note, created_by, customer_name, customer_phone, branch)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          dto.dueDate ?? null,
          dto.note?.trim() ?? '',
          userId,
          dto.customerName?.trim() ?? '',
          dto.customerPhone?.trim() ?? '',
          branch,
        ],
      );

      for (const item of dto.items) {
        // Katalog narxi bo'lsa, buyurtma paytidagi narx sifatida qayd etiladi.
        await manager.query(
          `INSERT INTO book_order_items (order_id, book_id, quantity, unit_price)
           SELECT $1, id, $3, price FROM books WHERE id = $2`,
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
    user: { id: number; role: AppRole },
  ) {
    await this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(
        `SELECT status, created_by AS "createdBy" FROM book_orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!order || (user.role === 'branch' && order.createdBy !== user.id)) {
        throw new NotFoundException('Buyurtma topilmadi.');
      }

      if (!TRANSITIONS[order.status as OrderStatus].includes(dto.status)) {
        throw new BadRequestException(
          'Buyurtmani bu holatdan tanlangan holatga ötkazib bölmaydi.',
        );
      }
      if (!ROLE_TARGETS[user.role].includes(dto.status)) {
        throw new ForbiddenException('Bu holatga ötkaziş huquqingiz yöq.');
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
    return this.findOrder(id, user.role === 'branch' ? user.id : undefined);
  }

  async setPricing(id: number, dto: PricingDto) {
    await this.dataSource.transaction(async (manager) => {
      const [order] = await manager.query(
        `SELECT status FROM book_orders WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (!order) throw new NotFoundException('Buyurtma topilmadi.');
      if (order.status === 'delivered' || order.status === 'cancelled') {
        throw new BadRequestException('Yakunlangan buyurtma narxini özgartirib bölmaydi.');
      }

      for (const item of dto.items) {
        const updated = await manager.query(
          `UPDATE book_order_items SET unit_price = $3
           WHERE id = $1 AND order_id = $2 RETURNING id`,
          [item.itemId, id, item.unitPrice],
        );
        if (!returnedRows(updated)[0]) {
          throw new BadRequestException('Buyurtmada bunday kitob qatori yöq.');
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

  /**
   * Buyurtma bo'yicha to'langan jami summani belgilaydi. To'lov faqat
   * oshirilishi mumkin; har bir oshirish filial hisob-kitobi jurnaliga
   * (book_payments) alohida yozuv bo'lib tushadi.
   */
  async setPayment(id: number, dto: PaymentDto, userId: number) {
    const order = await this.findOrder(id);
    if (order.status === 'cancelled') {
      throw new BadRequestException('Bekor qilingan buyurtmaga tölov kiritib bölmaydi.');
    }
    if (order.unpricedItems > 0) {
      throw new BadRequestException('Tölovdan oldin barça kitoblar narxi kiritilişi kerak.');
    }
    if (dto.paidAmount > order.total) {
      throw new BadRequestException('Tölangan summa jami summadan oşib ketdi.');
    }
    const delta = Math.round((dto.paidAmount - order.paidAmount) * 100) / 100;
    if (delta < 0) {
      throw new BadRequestException('Kiritilgan tölovni kamaytirib bölmaydi.');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.query(
        `UPDATE book_orders SET paid_amount = $2, updated_at = now() WHERE id = $1`,
        [id, dto.paidAmount],
      );
      if (delta > 0) {
        const [payment] = await manager.query(
          `INSERT INTO book_payments (branch, amount, note, order_id, created_by)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [order.branch || (await this.defaultBranch()), delta, `#${id} buyurtma uçun`, id, userId],
        );
        await manager.query(
          `INSERT INTO book_payment_allocations (payment_id, order_id, amount) VALUES ($1, $2, $3)`,
          [payment.id, id, delta],
        );
      }
    });
    return this.findOrder(id);
  }
}
