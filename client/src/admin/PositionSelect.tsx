import type { HrDepartment } from "../services/hrApi";
import { inputClass } from "./ui";

/**
 * O'quv markazidagi hamma lavozimlar bitta ro'yxatda, bo'limlar bo'yicha guruhlangan.
 * Lavozim tanlansa bo'lim ham o'zi aniqlanadi.
 */
export default function PositionSelect({ structure, value, onChange, required, disabled, emptyLabel = "Tanlang" }: {
  structure: HrDepartment[];
  value: string;
  onChange: (positionId: string, departmentId: string) => void;
  required?: boolean;
  disabled?: boolean;
  emptyLabel?: string;
}) {
  return (
    <select className={inputClass} value={value} required={required} disabled={disabled}
      onChange={(e) => {
        const id = e.target.value;
        const dep = structure.find((d) => d.positions.some((p) => String(p.id) === id));
        onChange(id, dep ? String(dep.id) : "");
      }}>
      <option value="">{emptyLabel}</option>
      {structure.filter((d) => d.positions.length).map((d) => (
        <optgroup key={d.id} label={d.name}>
          {d.positions.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
