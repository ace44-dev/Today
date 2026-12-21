import { adminApi, buildQuery } from "./adminApi";

export type EmployeeStatus = "active" | "probation" | "leave" | "dismissed";
export type PayType = "monthly" | "daily" | "hourly";

export const STATUS_OPTIONS: Array<{ value: EmployeeStatus; label: string }> = [
  { value: "active", label: "Faol" },
  { value: "probation", label: "Sinov muddati" },
  { value: "leave", label: "Ta’tilda" },
  { value: "dismissed", label: "Işdan böşatilgan" },
];
export const PAY_TYPE_OPTIONS: Array<{ value: PayType; label: string }> = [
  { value: "monthly", label: "Oylik" },
  { value: "daily", label: "Kunlik" },
  { value: "hourly", label: "Soatlik" },
];

export interface EmployeeListItem {
  id: number;
  fullName: string;
  lastName: string;
  firstName: string;
  middleName: string | null;
  filialId: number | null;
  filialName: string | null;
  departmentId: number | null;
  departmentName: string | null;
  positionId: number | null;
  positionName: string | null;
  phone: string | null;
  email: string | null;
  birthDate: string | null;
  hireDate: string | null;
  status: EmployeeStatus;
  payType: PayType;
  payAmount: number;
  userId: number | null;
  userName: string | null;
}

export interface EmployeeCard extends EmployeeListItem {
  gender: "male" | "female" | null;
  passportSeries: string | null;
  pinfl: string | null;
  address: string | null;
  emergencyName: string | null;
  emergencyPhone: string | null;
  education: string | null;
  notes: string | null;
  dismissedAt: string | null;
  dismissedReason: string | null;
}

export type EmployeeInput = Partial<Omit<EmployeeCard, "id" | "fullName" | "filialName" | "departmentName" | "positionName" | "userName">>;

export interface EmployeeStats { total: number; active: number; probation: number; leave: number; dismissed: number }
export interface HrDepartment { id: number; name: string; employeeCount: number; positions: Array<{ id: number; name: string }> }
export interface LinkableUser { id: number; fullName: string; role: string; phone: string | null }

export const listEmployees = (params: { q?: string; status?: string; departmentId?: string }) =>
  adminApi<{ items: EmployeeListItem[]; stats: EmployeeStats }>(`/hr/employees${buildQuery(params)}`);
export const getEmployee = (id: number) => adminApi<EmployeeCard>(`/hr/employees/${id}`);
export const createEmployee = (body: EmployeeInput) =>
  adminApi<EmployeeCard>("/hr/employees", { method: "POST", body: JSON.stringify(body) });
export const updateEmployee = (id: number, body: EmployeeInput) =>
  adminApi<EmployeeCard>(`/hr/employees/${id}`, { method: "PATCH", body: JSON.stringify(body) });
export const getHrStructure = () => adminApi<HrDepartment[]>("/hr/structure");
export const createDepartment = (name: string) =>
  adminApi<{ id: number; name: string }>("/hr/departments", { method: "POST", body: JSON.stringify({ name }) });
export const createPosition = (departmentId: number, name: string) =>
  adminApi<{ id: number; name: string }>("/hr/positions", { method: "POST", body: JSON.stringify({ departmentId, name }) });
export const getLinkableUsers = () => adminApi<LinkableUser[]>("/hr/linkable-users");

// ---- Excel import ----
export interface HrImportedFields {
  last_name: string;
  first_name: string;
  middle_name?: string;
  filial?: string;
  department?: string;
  position?: string;
  phone?: string;
  email?: string;
  birth_date?: string;
  gender?: "male" | "female";
  passport_series?: string;
  pinfl?: string;
  hire_date?: string;
  status: EmployeeStatus;
  pay_type: PayType;
  pay_amount: number;
  address?: string;
}
export interface HrImportMappingColumn { column: number; header: string; field: string; label: string; sample: string[] }
export interface HrImportRow {
  row: number;
  fields: HrImportedFields;
  level: "ready" | "attention" | "error";
  issues: string[];
  duplicate: string | null;
  userName: string | null;
}
export interface HrImportPreview {
  mapping: HrImportMappingColumn[];
  rows: HrImportRow[];
  filials: { ours: Array<{ id: number; name: string }>; source: Array<{ source: string; count: number; filialId: number | null }> };
  summary: { total: number; ready: number; attention: number; errors: number; duplicates: number };
  ai: { mapping: boolean };
}
export interface HrImportResult { created: number; total: number; skipped: Array<{ index: number; name: string; reason: string }> }

export const HR_IMPORT_FIELD_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "— Işlatilmaydi —" },
  { value: "full_name", label: "F.I.O (bitta katakda)" },
  { value: "last_name", label: "Familiya" },
  { value: "first_name", label: "Ism" },
  { value: "middle_name", label: "Otasining ismi" },
  { value: "filial", label: "Filial" },
  { value: "department", label: "Bölim" },
  { value: "position", label: "Lavozim" },
  { value: "phone", label: "Telefon" },
  { value: "email", label: "Email" },
  { value: "birth_date", label: "Tuğilgan sana" },
  { value: "gender", label: "Jins" },
  { value: "passport_series", label: "Pasport seriyasi" },
  { value: "pinfl", label: "PINFL" },
  { value: "hire_date", label: "Iş boşlagan sana" },
  { value: "status", label: "Holat" },
  { value: "pay_type", label: "Iş haqi turi" },
  { value: "pay_amount", label: "Iş haqi" },
  { value: "address", label: "Manzil" },
];

export function previewEmployeeImport(file: File, mapping?: string[]): Promise<HrImportPreview> {
  const body = new FormData();
  body.append("file", file);
  if (mapping) body.append("mapping", JSON.stringify(mapping));
  return adminApi("/hr/import/preview", { method: "POST", body });
}
export const commitEmployeeImport = (rows: Array<HrImportedFields & { filialId: number | null }>): Promise<HrImportResult> =>
  adminApi("/hr/import/commit", { method: "POST", body: JSON.stringify({ rows }) });
