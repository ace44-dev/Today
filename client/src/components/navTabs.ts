/** Bir ma'noli bir nechta sahifa menyuda bitta band bo'ladi; panel shu sahifalar ustida yorliqlarni ko'rsatadi. */
export type NavTab = { label: string; path: string };

/** Yo'l shu sahifaga tegishlimi (ichki sahifalari ham, masalan `/kpi/12`). */
export function onPath(pathname: string, path: string): boolean {
  const clean = path.replace(/\/+$/, "") || "/";
  return clean === "/" ? pathname === "/" : pathname === clean || pathname.startsWith(`${clean}/`);
}

/** Hozirgi sahifa qaysi guruhda (yorliqlari bilan); guruhda bo'lmasa yoki yorliq bitta bo'lsa null. */
export function activeTabs(items: { tabs?: NavTab[] }[], pathname: string): NavTab[] | null {
  for (const item of items) {
    if (item.tabs && item.tabs.length > 1 && item.tabs.some((tab) => onPath(pathname, tab.path))) return item.tabs;
  }
  return null;
}

/** Menyu bandi faol: o'z sahifasida yoki guruhidagi istalgan sahifada. */
export function inGroup(item: { tabs?: NavTab[] }, pathname: string): boolean {
  return Boolean(item.tabs?.some((tab) => onPath(pathname, tab.path)));
}


/** Menyuda birlashadigan sahifalar: birinchisining o'rnida bitta band (`label`), qolganlari uning yorlig'i. */
export type NavMerge = { label: string; paths: string[]; tabLabels?: Record<string, string> };

/**
 * Rol bo'yicha suzilgan menyuni birlashtiradi: guruhdan kamida ikki sahifa ko'rinsa, ular bitta bandga yig'iladi.
 * `toPath` — yorliq manzili (masalan panel subdomenida `/admin` olib tashlanadi).
 */
export function mergeNav<T extends { label: string; path: string }>(items: T[], groups: NavMerge[], toPath: (path: string) => string = (path) => path): (T & { tabs?: NavTab[] })[] {
  let out: (T & { tabs?: NavTab[] })[] = [...items];
  for (const group of groups) {
    const members = group.paths.map((path) => out.find((item) => item.path === path)).filter((item): item is T & { tabs?: NavTab[] } => Boolean(item));
    if (members.length < 2) continue;
    const tabs = members.map((item) => ({ label: group.tabLabels?.[item.path] ?? item.label, path: toPath(item.path) }));
    const head = { ...members[0], label: group.label, tabs };
    out = out.flatMap((item) => (item === members[0] ? [head] : members.includes(item) ? [] : [item]));
  }
  return out;
}
