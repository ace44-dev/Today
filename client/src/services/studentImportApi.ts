import { adminApi } from "./adminApi";

export interface ImportedFields {
  full_name: string;
  phone1?: string;
  extra_phones?: string[];
  birth_date?: string;
  district?: string;
  mahalla?: string;
  street?: string;
  house_no?: string;
  school?: string;
  grade?: string;
  father_name?: string;
  father_phone?: string;
  mother_name?: string;
  mother_phone?: string;
  courses?: string[];
  medium?: string;
  source?: string;
}

export interface ImportMappingColumn {
  column: number;
  header: string;
  field: string;
  label: string;
  sample: string[];
}

export interface ImportPreviewRow {
  row: number;
  fields: ImportedFields;
  level: "ready" | "incomplete" | "error";
  missing: string[];
  issues: string[];
  duplicate: string | null;
  samePhone: string | null;
}

export interface ImportPreview {
  mapping: ImportMappingColumn[];
  rows: ImportPreviewRow[];
  summary: { total: number; ready: number; incomplete: number; errors: number; duplicates: number };
  ai: { mapping: boolean; values: boolean };
}

export interface ImportCommitResult {
  created: number;
  total: number;
  skipped: Array<{ index: number; name: string; reason: string }>;
}

export const IMPORT_FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "— Ishlatilmaydi —" },
  { value: "full_name", label: "Ism-familiya" },
  { value: "phone1", label: "Asosiy telefon" },
  { value: "phone2", label: "Qöşimça telefon" },
  { value: "birth_date", label: "Tuğilgan sana" },
  { value: "district", label: "Tuman / şahar" },
  { value: "mahalla", label: "Mahalla" },
  { value: "street", label: "Köça" },
  { value: "house_no", label: "Uy raqami" },
  { value: "school", label: "Maktab / öqiş joyi" },
  { value: "grade", label: "Sinf" },
  { value: "father_name", label: "Otasi (ism)" },
  { value: "father_phone", label: "Otasi telefoni" },
  { value: "mother_name", label: "Onasi (ism)" },
  { value: "mother_phone", label: "Onasi telefoni" },
  { value: "courses", label: "Kurs(lar)" },
  { value: "medium", label: "Ta’lim tili" },
  { value: "source", label: "Qayerdan eşitgan" },
];

/** `mapping` berilsa AI ustun moslashi o'tkazib yuboriladi (foydalanuvchi qo'lda tuzatgan). */
export function previewStudentImport(file: File, mapping?: string[]): Promise<ImportPreview> {
  const body = new FormData();
  body.append("file", file);
  if (mapping) body.append("mapping", JSON.stringify(mapping));
  return adminApi("/students/import/preview", { method: "POST", body });
}

export const commitStudentImport = (rows: ImportedFields[]): Promise<ImportCommitResult> =>
  adminApi("/students/import/commit", { method: "POST", body: JSON.stringify({ rows }) });
