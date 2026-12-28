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

export const getBooks = () => adminApi<Book[]>("/books");
export const getBooksPage = (params: Record<string, QueryValue>) =>
  adminApi<Paged<Book>>(`/books${buildQuery(params)}`);
export const createBook = (input: BookInput) =>
  adminApi<Book>("/books", { method: "POST", body: JSON.stringify(input) });
export const updateBook = (id: number, input: Partial<BookInput> & { isActive?: boolean }) =>
  adminApi<Book>(`/books/${id}`, { method: "PATCH", body: JSON.stringify(input) });
