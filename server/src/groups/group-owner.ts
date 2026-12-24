/** Guruhni kim yuritadi: menejer va moliyachi. Biriktirilmagan (NULL) guruh filialdagi hamma menejer/moliyachiga ochiq. */
export interface GroupOwner {
  role: string;
  userId: number;
  /** `true` bo'lsa faqat o'ziga biriktirilgan guruhlar (biriktirilmaganlar sanalmaydi). KPI hisobi uchun. */
  strict?: boolean;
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
  if (owner.strict) return `(${column} = ${id})`;
  // O'rniga ishlash: hamkasbi kasal yoki yo'q bo'lsa, belgilangan kunlarda uning guruhlari ham ko'rinadi.
  const covered = `SELECT c.absent_user_id FROM owner_covers c WHERE c.cover_user_id = ${id} AND c.role = '${owner.role}' AND c.cancelled_at IS NULL
      AND (now() AT TIME ZONE 'Asia/Tashkent')::date BETWEEN c.date_from AND c.date_to`;
  return `(${column} IS NULL OR ${column} = ${id} OR ${column} IN (${covered}))`;
}

/**
 * So'rov egasi (ko'rish doirasi). Moliyachi `X-Owner-Scope: all` yuborsa — "butun markaz" rejimi: filialdagi hamma o'quvchi va guruh ko'rinadi
 * (hamkasbi kelmaganda uning o'quvchilaridan ham to'lov olish uchun); aks holda faqat o'ziga biriktirilgan guruhlar.
 * Boshqa rollar uchun sarlavha e'tiborga olinmaydi.
 */
export function ownerOfRequest(request?: { user?: { role: string; sub: number }; headers?: Record<string, string | string[] | undefined> }): GroupOwner | undefined {
  const user = request?.user;
  if (!user) return undefined;
  const header = request?.headers?.['x-owner-scope'];
  if (user.role === 'accountant' && (Array.isArray(header) ? header[0] : header) === 'all') return undefined;
  return { role: user.role, userId: user.sub };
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

/**
 * Guruhlarni xodimlar orasida teng taqsimlash rejasi (sof funksiya): egasi yo'q yoki ro'yxatda bo'lmagan guruhlar eng kam yuklangan
 * xodimga beriladi, so'ng eng ko'p va eng kam yuklangan orasidagi farq 1 dan oshmaguncha guruhlar ko'chiriladi.
 * Natija: faqat egasi o'zgargan guruhlar (guruh id → yangi xodim id).
 */
export function planGroupRebalance(peopleIds: number[], groups: { id: number; owner: number | null }[]): Map<number, number> {
  const changes = new Map<number, number>();
  if (peopleIds.length < 2) return changes;
  const load = new Map<number, number[]>(peopleIds.map((id) => [id, []]));
  const free: number[] = [];
  for (const group of groups) {
    const list = group.owner === null ? undefined : load.get(group.owner);
    if (list) list.push(group.id);
    else free.push(group.id);
  }
  const order = () => [...load.entries()].sort((a, b) => a[1].length - b[1].length || a[0] - b[0]);
  for (const id of free) {
    const [personId, list] = order()[0];
    list.push(id);
    changes.set(id, personId);
  }
  for (;;) {
    const sorted = order();
    const [lightId, light] = sorted[0];
    const [, heavy] = sorted[sorted.length - 1];
    if (heavy.length - light.length <= 1) break;
    const moved = heavy.pop() as number;
    light.push(moved);
    changes.set(moved, lightId);
  }
  // Boshida kimga tegishli bo'lsa, o'shaning o'zida qolgan guruhlar o'zgarish emas.
  for (const group of groups) if (changes.get(group.id) === group.owner) changes.delete(group.id);
  return changes;
}

/** Filialda yangi menejer/moliyachi paydo bo'lganda yoki guruhlar ajratilmaganda: shu rol bo'yicha guruhlarni teng bo'ladi. */
export async function rebalanceGroupOwners(
  db: { query: (sql: string, params?: unknown[]) => Promise<any> }, // eslint-disable-line @typescript-eslint/no-explicit-any
  role: string,
  filialId: number | null | undefined,
): Promise<number> {
  if (!isGroupOwnerRole(role) || filialId === null || filialId === undefined) return 0;
  const column = ownerColumn(role);
  const people: { id: number }[] = await db.query(`SELECT id FROM users WHERE role = $1 AND is_active AND filial_id = $2 ORDER BY id`, [role, filialId]);
  if (people.length < 2) return 0;
  const groups: { id: number; owner: number | null }[] = await db.query(`SELECT id, ${column} AS owner FROM groups WHERE filial_id = $1 AND is_active ORDER BY id`, [filialId]);
  const changes = planGroupRebalance(people.map((person) => person.id), groups);
  for (const [groupId, personId] of changes) await db.query(`UPDATE groups SET ${column} = $2 WHERE id = $1`, [groupId, personId]);
  return changes.size;
}
