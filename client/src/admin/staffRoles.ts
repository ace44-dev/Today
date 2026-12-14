import type { StaffUser } from "../services/api";

export const ROLE_OPTIONS: { value: StaffUser["role"]; label: string }[] = [
  { value: "superadmin", label: "Superadmin" },
  { value: "manager", label: "Menejer (qabul)" },
  { value: "examiner", label: "Examiner (imtihon)" },
  { value: "publisher", label: "Nashriyot (tipografiya)" },
  { value: "teacher", label: "O‘qituvchi" },
  { value: "author", label: "Savol tuzuvchi" },
  { value: "warehouse", label: "Ombor mudiri" },
  { value: "branch", label: "Filial (kitob buyurtmachisi)" },
  { value: "tablet", label: "Imtihon plansheti" },
  { value: "yurist", label: "Yurist (yuridik bo‘lim)" },
  { value: "accountant", label: "Buxgalter (moliya)" },
  { value: "support_teacher", label: "Support teacher (qoldirilgan darslar)" },
];

export const roleLabel = (role: StaffUser["role"]) => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
