import { adminApi, buildQuery, type Paged, type QueryValue } from "./adminApi";

export interface Book {
  id: number;
  title: string;
  subject: string;
  grade: string;
  pages: number | null;
  description: string;
  /** Nashriyotdan olish narxi (bir nusxa); buyurtmada shu narx qayd etiladi. */
  price: number | null;
  /** O'quvchiga sotish narxi; bo'sh bo'lsa olish narxiga teng. */
  salePrice: number | null;
  category: string;
  /** Yuklangan muqova rasmi (`/uploads/...`) yoki nashriyot kiritgan data URL. */
  coverImage: string | null;
  /** Yuklangan PDF (`/uploads/...`). */
  fileUrl: string | null;
  isActive: boolean;
  createdAt: string;
}

export type BookInput = {
  title: string;
  subject?: string;
  grade?: string;
  pages?: number;
  description?: string;
  price?: number;
  salePrice?: number;
  category?: string;
  /** Bo'sh qator — olib tashlash. */
  coverImage?: string;
  fileUrl?: string;
};

export type OrderStatus = "new" | "accepted" | "printing" | "ready" | "delivering" | "delivered" | "cancelled";
export type PaymentStatus = "unpaid" | "partial" | "paid";

export interface BookOrder {
  id: number;
  status: OrderStatus;
  dueDate: string | null;
  note: string;
  branch: string;
  customerName: string;
  customerPhone: string;
  paidAmount: number;
  createdAt: string;
  updatedAt: string;
  createdByName: string | null;
  itemCount: number;
  totalQuantity: number;
  total: number;
  unpricedItems: number;
  paymentStatus: PaymentStatus;
}

export interface BookOrderItem {
  id: number;
  bookId: number;
  title: string;
  subject: string;
  grade: string;
  quantity: number;
  unitPrice: number | null;
}

export interface BookOrderEvent {
  id: number;
  status: OrderStatus;
  note: string;
  createdAt: string;
  userName: string | null;
}

export interface BookOrderDetail extends BookOrder {
  items: BookOrderItem[];
  events: BookOrderEvent[];
}

export const getBooks = () => adminApi<Book[]>("/books");
export const getBooksPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Book>>(`/books${buildQuery(params)}`);
export const createBook = (input: BookInput) =>
  adminApi<Book>("/books", { method: "POST", body: JSON.stringify(input) });
export const updateBook = (id: number, input: Partial<BookInput> & { isActive?: boolean }) =>
  adminApi<Book>(`/books/${id}`, { method: "PATCH", body: JSON.stringify(input) });

export const getBookOrders = () => adminApi<BookOrder[]>("/book-orders");
export const getBookOrdersPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<BookOrder>>(`/book-orders${buildQuery(params)}`);
export const getBookOrderCounts = () => adminApi<Record<string, number>>("/book-orders/counts");
export const getBookOrder = (id: number) => adminApi<BookOrderDetail>(`/book-orders/${id}`);
export const createBookOrder = (input: {
  items: { bookId: number; quantity: number }[];
  dueDate?: string;
  note?: string;
  branch?: string;
  customerName?: string;
  customerPhone?: string;
}) => adminApi<BookOrderDetail>("/book-orders", { method: "POST", body: JSON.stringify(input) });
export const changeBookOrderStatus = (id: number, status: OrderStatus, note?: string) =>
  adminApi<BookOrderDetail>(`/book-orders/${id}/status`, {
    method: "POST",
    body: JSON.stringify({ status, note: note || undefined }),
  });
export const setBookOrderPricing = (id: number, items: { itemId: number; unitPrice: number }[]) =>
  adminApi<BookOrderDetail>(`/book-orders/${id}/pricing`, { method: "PATCH", body: JSON.stringify({ items }) });
export const setBookOrderPayment = (id: number, paidAmount: number) =>
  adminApi<BookOrderDetail>(`/book-orders/${id}/payment`, { method: "PATCH", body: JSON.stringify({ paidAmount }) });
