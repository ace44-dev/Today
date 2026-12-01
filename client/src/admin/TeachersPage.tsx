import { Users } from "lucide-react";

export default function TeachersPage() {
  return (
    <div className="admin-page">
      <div className="admin-page-title">
        <span className="admin-page-icon">
          <Users size={24} />
        </span>
        <div>
          <h2>O‘qituvchilar</h2>
          <p>Markaz o‘qituvchilari haqidagi ma’lumotlarni boshqarish.</p>
        </div>
      </div>

      <div className="admin-empty">
        <Users size={35} />
        <h3>O‘qituvchilar moduli</h3>
        <p>
          Bu bo‘limni to‘liq ishlatish uchun o‘qituvchilar
          jadvali, NestJS moduli va API endpointlarini yaratamiz.
        </p>
      </div>
    </div>
  );
}