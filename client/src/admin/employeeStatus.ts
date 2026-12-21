import { STATUS_OPTIONS, type EmployeeStatus } from "../services/hrApi";

export const STATUS_STYLE: Record<EmployeeStatus, string> = {
  active: "bg-emerald-50 text-emerald-700",
  probation: "bg-sky-50 text-sky-700",
  leave: "bg-amber-50 text-amber-700",
  dismissed: "bg-gray-100 text-gray-600",
};
export const STATUS_LABEL = Object.fromEntries(STATUS_OPTIONS.map((item) => [item.value, item.label])) as Record<EmployeeStatus, string>;
