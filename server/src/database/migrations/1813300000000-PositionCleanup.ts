import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Lavozim nomi kaliti (hr-sync-logic.positionKey bilan bir xil): alifbo farqi va apostrof turi hisobga olinmaydi. */
const key = (name: string) => name.normalize('NFC').toLowerCase().trim().replace(/\s+/g, ' ')
  .replace(/[\u2018\u2019\u02bb\u02bc`´]/g, "'")
  .replace(/ç/g, 'ch').replace(/ş/g, 'sh').replace(/ö/g, "o'").replace(/ğ/g, "g'").replace(/'+/g, "'");
const ascii = (name: string) => !/[çşöğ]/.test(name);

/**
 * Lavozimlar tozalanadi: bir bo'limdagi takrorlar ("Moliyaçi" va "Moliyachi") bittaga birlashadi, umumiy "Menejer"
 * "Servis menejeri"ga qo'shiladi, "Superadmin" lavozimi "Yoshulli" deb ataladi. Xodimlar, test varaqlari va
 * yo'riqnoma bo'limlaridagi havolalar saqlanib qolgan lavozimga o'tkaziladi.
 */
export class PositionCleanup1813300000000 implements MigrationInterface {
  name = 'PositionCleanup1813300000000';

  private async merge(q: QueryRunner, from: number, to: number) {
    await q.query(`UPDATE employees SET position_id = $2 WHERE position_id = $1`, [from, to]);
    await q.query(`UPDATE hr_test_papers SET position_id = $2 WHERE position_id = $1`, [from, to]);
    await q.query(`UPDATE hr_guides SET position_id = $2 WHERE position_id = $1`, [from, to]);
    await q.query(
      `UPDATE hr_guides SET position_ids = ARRAY(SELECT DISTINCT unnest(array_replace(position_ids, $1::int, $2::int)))
        WHERE $1 = ANY(position_ids)`, [from, to]);
    await q.query(
      `UPDATE hr_positions t SET shift_id = f.shift_id FROM hr_positions f WHERE t.id = $2 AND f.id = $1 AND t.shift_id IS NULL`, [from, to]);
    await q.query(`DELETE FROM hr_positions WHERE id = $1`, [from]);
  }

  async up(q: QueryRunner): Promise<void> {
    const rows: Array<{ id: number; departmentId: number; name: string; department: string }> = await q.query(
      `SELECT p.id, p.department_id AS "departmentId", p.name, d.name AS department
         FROM hr_positions p JOIN hr_departments d ON d.id = p.department_id ORDER BY p.id`);
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const k = `${row.departmentId}|${key(row.name)}`;
      groups.set(k, [...(groups.get(k) ?? []), row]);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const keep = list.find((r) => ascii(r.name)) ?? list[0];
      for (const r of list) if (r.id !== keep.id) await this.merge(q, r.id, keep.id);
    }
    const left: typeof rows = await q.query(
      `SELECT p.id, p.department_id AS "departmentId", p.name, d.name AS department
         FROM hr_positions p JOIN hr_departments d ON d.id = p.department_id ORDER BY p.id`);
    const find = (department: string, name: string) =>
      left.find((r) => key(r.department) === key(department) && key(r.name) === key(name));
    const generic = find('Boshqaruv', 'Menejer');
    const service = find('Boshqaruv', 'Servis menejeri');
    if (generic && service) await this.merge(q, generic.id, service.id);
    else if (generic) await q.query(`UPDATE hr_positions SET name = 'Servis menejeri' WHERE id = $1`, [generic.id]);
    const owner = find('Boshqaruv', 'Superadmin');
    if (owner && !find('Boshqaruv', 'Yoshulli')) await q.query(`UPDATE hr_positions SET name = 'Yoshulli' WHERE id = $1`, [owner.id]);
    for (const r of left) {
      if (!ascii(r.name) && left.filter((x) => x.departmentId === r.departmentId && key(x.name) === key(r.name)).length === 1) {
        // Yagona qolgan, lekin boshqa alifboda yozilgan lavozim (masalan "Tozalovçi") tizimdagi yozuvga keltiriladi.
        await q.query(`UPDATE hr_positions SET name = $2 WHERE id = $1`, [r.id, r.name.replace(/ç/g, 'ch').replace(/ş/g, 'sh').replace(/ö/g, "o'").replace(/ğ/g, "g'")]);
      }
    }
  }

  async down(): Promise<void> {
    // Birlashtirilgan lavozimlarni qayta ajratib bo'lmaydi.
  }
}
