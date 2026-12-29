import type { StaffUser } from "../services/api";

export const ROLE_OPTIONS: { value: StaffUser["role"]; label: string }[] = [
  { value: "superadmin", label: "Yoshulli" },
  { value: "manager", label: "Servis menejeri" },
  { value: "examiner", label: "Imtihonçi" },
  { value: "publisher", label: "Naşriyot" },
  { value: "teacher", label: "Öqituvçi" },
  { value: "author", label: "Savol tuzuvçi" },
  { value: "warehouse", label: "Ombor mudiri" },
  { value: "branch", label: "Filial (kitob buyurtmaçisi)" },
  { value: "tablet", label: "Imtihon planşeti" },
  { value: "yurist", label: "Yurist (yuridik bölim)" },
  { value: "accountant", label: "Moliyaçi" },
  { value: "hr", label: "HR (kadrlar bölimi)" },
  { value: "head_manager", label: "Bosh menejer" },
  { value: "chief_accountant", label: "Bosh moliyaçi" },
  { value: "head_teacher", label: "Bosh öqituvçi (akademik nazorat)" },
  { value: "support_teacher", label: "Support öqituvçi (qoldirilgan darslar)" },
  { value: "sales", label: "Sotuv menejeri" },
];

export const roleLabel = (role: StaffUser["role"]) => ROLE_OPTIONS.find((r) => r.value === role)?.label ?? role;
