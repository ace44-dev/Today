import type { StaffUser } from "../services/api";

export const ROLE_OPTIONS: { value: StaffUser["role"]; label: string }[] = [
  { value: "superadmin", label: "Superadmin" },
  { value: "manager", label: "Menejer (qabul)" },
  { value: "examiner", label: "Examiner (imtihon)" },
  { value: "publisher", label: "Naşriyot (tipografiya)" },
  { value: "teacher", label: "Öqituvçi" },
  { value: "author", label: "Savol tuzuvçi" },
  { value: "warehouse", label: "Ombor mudiri" },
  { value: "branch", label: "Filial (kitob buyurtmaçisi)" },
  { value: "tablet", label: "Imtihon planşeti" },
  { value: "yurist", label: "Yurist (yuridik bölim)" },
  { value: "accountant", label: "Buxgalter (moliya)" },
  { value: "hr", label: "HR (kadrlar bölimi)" },
  { value: "support_teacher", label: "Support teacher (qoldirilgan darslar)" },
];

export const roleLabel = (role: StaffUser["role"]) => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
