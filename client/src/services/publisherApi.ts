import { adminApi } from "./adminApi";
import type { PublisherBook } from "../publisher/PublisherDataContext";

/** Nashriyot portali API si (`/publisher/*`): kitoblar katalogi. Buyurtma va hisob-kitob `bookflow` orqali. */

export const getPortalBooks = () => adminApi<PublisherBook[]>("/publisher/books");

type BookPayload = Omit<PublisherBook, "id">;

export const createPortalBook = (book: BookPayload) =>
  adminApi<PublisherBook>("/publisher/books", { method: "POST", body: JSON.stringify(book) });

export const updatePortalBook = (id: string, book: BookPayload) =>
  adminApi<PublisherBook>(`/publisher/books/${id}`, { method: "PATCH", body: JSON.stringify(book) });
