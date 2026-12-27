import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { ROLE_POSITIONS, positionKey, splitFullName, syncRoles } from './hr-sync-logic.js';

/** Tizim hisoblarini (o'qituvchi, menejer, moliyachi...) HR xodim kartalariga bog'laydi. Takror ishlatish xavfsiz. */
@Injectable()
export class HrSyncService {
  constructor(private readonly dataSource: DataSource) {}

  /** Kartasi yo'q faol hisoblar bormi (arzon tekshiruv). */
  async pendingCount(): Promise<number> {
    const [row] = await this.dataSource.query(
      `SELECT count(*)::int AS n FROM users u
       WHERE u.is_active AND u.role = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM employees e WHERE e.user_id = u.id)`, [syncRoles()]);
    return row?.n ?? 0;
  }

  async syncUsers(): Promise<{ created: number; linked: number; departments: number; positions: number }> {
    return this.dataSource.transaction(async (manager) => {
      // Hisobdagi telefon raqami karta bo'sh bo'lsa kartaga ko'chadi (HR botda raqam bilan ulanish uchun).
      await manager.query(
        `UPDATE employees e SET phone = u.phone, updated_at = now() FROM users u
         WHERE e.user_id = u.id AND (e.phone IS NULL OR e.phone = '') AND u.phone IS NOT NULL AND u.phone <> ''`,
      );
      let departments = 0;
      let positions = 0;
      const depIds = new Map<string, number>();
      const posIds = new Map<string, number>();
      // Faqat tizimda haqiqatan hisobi bor rollar uchun bo'lim va lavozim ochiladi (bo'sh lavozim ro'yxatni to'ldirmasin).
      const usedRoles: string[] = (await manager.query(
        `SELECT DISTINCT role FROM users WHERE is_active AND role = ANY($1::text[])`, [syncRoles()],
      )).map((r: { role: string }) => r.role);
      for (const { department, position } of usedRoles.map((role) => ROLE_POSITIONS[role])) {
        if (!depIds.has(department)) {
          const [found] = await manager.query(`SELECT id FROM hr_departments WHERE lower(name) = lower($1) LIMIT 1`, [department]);
          if (found) depIds.set(department, found.id);
          else { const [row] = await manager.query(`INSERT INTO hr_departments (name) VALUES ($1) RETURNING id`, [department]); depIds.set(department, row.id); departments += 1; }
        }
        const key = `${department}|${position}`;
        const depId = depIds.get(department)!;
        const depPositions: Array<{ id: number; name: string }> = await manager.query(`SELECT id, name FROM hr_positions WHERE department_id = $1 ORDER BY id`, [depId]);
        const foundPos = depPositions.find((row) => positionKey(row.name) === positionKey(position));
        if (foundPos) posIds.set(key, foundPos.id);
        else { const [row] = await manager.query(`INSERT INTO hr_positions (department_id, name) VALUES ($1, $2) RETURNING id`, [depId, position]); posIds.set(key, row.id); positions += 1; }
      }
      // Email bo'yicha mavjud kartani hisobga bog'lash (HR Hub'dan import qilinganlar).
      const linkedRows = await manager.query(
        `UPDATE employees e SET user_id = u.id, updated_at = now()
         FROM users u WHERE e.user_id IS NULL AND u.is_active AND u.role = ANY($1::text[])
           AND e.email IS NOT NULL AND lower(e.email) = lower(u.email)
           AND NOT EXISTS (SELECT 1 FROM employees x WHERE x.user_id = u.id) RETURNING e.id`, [syncRoles()]);
      const linked = Array.isArray(linkedRows[0]) ? linkedRows[0].length : linkedRows.length;
      const users = await manager.query(
        `SELECT u.id, u.full_name AS "fullName", u.role, u.phone, u.email, u.filial_id AS "filialId", u.monthly_salary AS salary, u.created_at::date::text AS hired
         FROM users u WHERE u.is_active AND u.role = ANY($1::text[]) AND NOT EXISTS (SELECT 1 FROM employees e WHERE e.user_id = u.id) ORDER BY u.id`, [syncRoles()]);
      let created = 0;
      for (const user of users as Array<{ id: number; fullName: string; role: string; phone: string | null; email: string | null; filialId: number | null; salary: string | null; hired: string }>) {
        const map = ROLE_POSITIONS[user.role];
        const name = splitFullName(user.fullName);
        await manager.query(
          `INSERT INTO employees (user_id, filial_id, last_name, first_name, middle_name, phone, email, department_id, position_id, hire_date, status, pay_type, pay_amount)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active', 'monthly', $11)
           ON CONFLICT (user_id) DO NOTHING`,
          [user.id, user.filialId, name.lastName, name.firstName, name.middleName, user.phone, user.email, depIds.get(map.department), posIds.get(`${map.department}|${map.position}`), user.hired, Number(user.salary ?? 0) || 0]);
        created += 1;
      }
      return { created, linked, departments, positions };
    });
  }
}
