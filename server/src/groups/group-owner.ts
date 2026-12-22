/** Guruhni kim yuritadi: menejer va moliyachi. Biriktirilmagan (NULL) guruh filialdagi hamma menejer/moliyachiga ochiq. */
export interface GroupOwner {
  role: string;
  userId: number;
}

export const GROUP_OWNER_ROLES = ['manager', 'accountant'] as const;
export type GroupOwnerRole = (typeof GROUP_OWNER_ROLES)[number];

export const isGroupOwnerRole = (role: string): role is GroupOwnerRole => (GROUP_OWNER_ROLES as readonly string[]).includes(role);

/** Rolga mos `groups` ustuni. */
export const ownerColumn = (role: GroupOwnerRole) => (role === 'manager' ? 'manager_user_id' : 'accountant_user_id');

/**
 * `groups` jadvalining (alias) shu xodimga tegishli yoki hech kimga biriktirilmagan guruhlarini tanlash sharti.
 * Menejer va moliyachidan boshqa rollar (superadmin va h.k.) uchun cheklov yo'q. Id tokendan olingan butun son, shuning uchun to'g'ridan-to'g'ri yoziladi.
 */
export function groupOwnerSql(alias: string, owner?: GroupOwner | null): string {
  if (!owner || !isGroupOwnerRole(owner.role)) return 'TRUE';
  const id = Math.trunc(Number(owner.userId));
  if (!Number.isInteger(id)) return 'FALSE';
  const column = `${alias}.${ownerColumn(owner.role)}`;
  return `(${column} IS NULL OR ${column} = ${id})`;
}

/** Xodim ketganda (o'chirilganda, roli yoki filiali o'zgarganda) guruhlari shu filialdagi birinchi faol xodimga, u bo'lmasa hech kimga biriktirilmagan holatga o'tadi. */
export async function reassignGroupsOf(
  db: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
  userId: number,
  role: string,
): Promise<void> {
  if (!isGroupOwnerRole(role)) return;
  const column = ownerColumn(role);
  await db.query(
    `UPDATE groups SET ${column} = (
       SELECT u.id FROM users u
        WHERE u.role = $2 AND u.is_active AND u.id <> $1 AND u.filial_id IS NOT DISTINCT FROM groups.filial_id
        ORDER BY u.id LIMIT 1)
      WHERE ${column} = $1`,
    [userId, role],
  );
}

/** Filial bosh menejeri: shu filialdagi eng birinchi (eng kichik id) faol menejer. U guruhlarni menejer va moliyachilarga biriktiradi. */
export async function isHeadManager(
  db: { query: (sql: string, params?: unknown[]) => Promise<unknown> },
  userId: number,
  filialId: number,
): Promise<boolean> {
  const rows = (await db.query(
    `SELECT id FROM users WHERE role = 'manager' AND is_active = true AND filial_id = $1 ORDER BY id LIMIT 1`,
    [filialId],
  )) as { id: number }[];
  return rows[0]?.id === userId;
}
