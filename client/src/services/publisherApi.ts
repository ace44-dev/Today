import { adminApi } from "./adminApi";
import type { Order, OrderStatus } from "../publisher/types";
import type { PublisherBook, PublisherPayment } from "../publisher/PublisherDataContext";

/** Nashriyot portali API si (`/publisher/*`): haqiqiy buyurtmalar, katalog va hisob-kitob. */

/** Server UTC ISO beradi; portal mahalliy vaqt ("2026-12-01T09:12:00") kutadi. */
function toLocalIso(value: string): string {
  const date = new Date(value);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}
const localize = (order: Order): Order => ({ ...order, createdAt: toLocalIso(order.createdAt) });

export const getPortalOrders = async () => (await adminApi<Order[]>("/publisher/orders")).map(localize);

export const setPortalOrderStatus = async (id: number, status: OrderStatus) =>
  localize(
    await adminApi<Order>(`/publisher/orders/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  );

export const getPortalBooks = () => adminApi<PublisherBook[]>("/publisher/books");

type BookPayload = Omit<PublisherBook, "id">;

export const createPortalBook = (book: BookPayload) =>
  adminApi<PublisherBook>("/publisher/books", { method: "POST", body: JSON.stringify(book) });

export const updatePortalBook = (id: string, book: BookPayload) =>
  adminApi<PublisherBook>(`/publisher/books/${id}`, { method: "PATCH", body: JSON.stringify(book) });

export const getPortalPayments = () => adminApi<PublisherPayment[]>("/publisher/payments");

export const createPortalPayment = (payment: Omit<PublisherPayment, "id">) =>
  adminApi<PublisherPayment>("/publisher/payments", { method: "POST", body: JSON.stringify(payment) });

export const updatePortalPayment = (id: string, payment: Pick<PublisherPayment, "date" | "amount" | "note" | "orderId">) =>
  adminApi<PublisherPayment>(`/publisher/payments/${id}`, { method: "PATCH", body: JSON.stringify(payment) });

export const deletePortalPayment = (id: string) =>
  adminApi<{ ok: true }>(`/publisher/payments/${id}`, { method: "DELETE" });
