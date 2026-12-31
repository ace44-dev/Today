export type ModuleSubdomain = 'superadmin' | 'manager' | 'qabul' | 'teacher' | 'publisher' | 'examiner' | 'warehouse' | 'branch' | 'yurist' | 'accountant' | 'hr' | 'support' | 'author' | 'sotuv' | 'loyiha';

const MODULE_PREFIX = /^(?:superadmin|manager|boshmenejer|boshmoliya|admin|qabul|teacher|publisher|examiner|warehouse|branch|yurist|accountant|hr|support|author|sotuv|loyiha)\./i;
/** Admin modulidagi bo'limlar (admin. subdomenida ildizdan boshlanadi). */
const ADMIN_SECTIONS =
  /^\/(?:manager|examiner|students|exam|groups|rooms|books|finance|reports|users|settings|courses|applications|schedule|teachers|tasks|attendance|messages|results|events|makeups|attendance-desk)(?:\/|$)/;
const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function isIpv4(hostname: string): boolean {
  const match = hostname.match(IPV4);
  return Boolean(match && match.slice(1).every((part) => Number(part) <= 255));
}

/** Asosiy sayt hosti: har qanday panel subdomenini (teacher., hr., sotuv. …) olib tashlaydi. */
export function siteHostname(hostname: string): string {
  return hostname.trim().replace(/\.$/, '').replace(MODULE_PREFIX, '');
}

function baseHostname(hostname: string): string {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (host === 'localhost' || host.endsWith('.localhost')) return '127.0.0.1.nip.io';
  if (isIpv4(host)) return `${host}.nip.io`;
  return host.replace(MODULE_PREFIX, '');
}

/** Mahalliy ishlab chiqish manzili (localhost, IP, nip.io) — faqat demo ma'lumot uchun ishlatiladi. */
export function isLocalDevHost(hostname = window.location.hostname): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  return host === 'localhost' || host.endsWith('.localhost') || isIpv4(host) || host.endsWith('.nip.io');
}

/** Shared login always lives on the base host; module hosts only host their panel. */
export function sharedLoginHostname(hostname: string): string | null {
  const base = baseHostname(hostname);
  return base && base !== hostname.toLowerCase() ? base : null;
}

export function isModuleSubdomain(module: ModuleSubdomain): boolean {
  const host = window.location.hostname.toLowerCase();
  return host.startsWith(`${module}.`) || Object.entries(HOST_ALIAS).some(([alias, target]) => target === module && host.startsWith(`${alias}.`));
}

/**
 * Bosh rollar o'z manzilida ochiladi: bosh menejer `boshmenejer.`, bosh moliyachi `boshmoliya.`.
 * Panelning o'zi o'sha (menejer / moliya), faqat manzil boshqa. Serverda DNS yozuvlari qo'shilgach
 * `VITE_HEAD_SUBDOMAINS=1` bilan yoqiladi; mahalliy (nip.io) manzilda doim yoqilgan.
 */
const HOST_ALIAS: Record<string, ModuleSubdomain> = { boshmenejer: 'manager', boshmoliya: 'accountant' };
const ROLE_HOST: Record<string, string> = { head_manager: 'boshmenejer', chief_accountant: 'boshmoliya' };

function headHostsEnabled(): boolean {
  return isLocalDevHost() || (import.meta.env as Record<string, string | undefined>).VITE_HEAD_SUBDOMAINS === '1';
}

/** Brauzer aynan shu rolning manzilidami (bosh rol `manager.` da bo'lsa — yo'q, `boshmenejer.` ga o'tadi). */
export function isOnRoleHost(module: ModuleSubdomain, role?: string | null): boolean {
  return window.location.hostname.toLowerCase().startsWith(`${hostPrefixFor(module, role)}.`);
}

/**
 * Bosh rol eski manzilda (`manager.` / `accountant.`) ochilsa, o'z manzili. Kerak bo'lmasa null.
 * Faqat modul subdomenida ishlaydi (asosiy saytdagi `/accountant` yo'liga tegmaydi).
 */
export function roleHostRedirect(module: ModuleSubdomain, role?: string | null): string | null {
  if (!role || !isModuleSubdomain(module) || isOnRoleHost(module, role)) return null;
  const { pathname, search, hash } = window.location;
  return moduleUrl(module, `${pathname}${search}${hash}`, role);
}

/** Rol uchun manzil boshi: bosh rollar o'z aliasida, qolganlar modul nomida. */
export function hostPrefixFor(module: ModuleSubdomain, role?: string | null): string {
  const alias = role ? ROLE_HOST[role] : undefined;
  return alias && HOST_ALIAS[alias] === module && headHostsEnabled() ? alias : module;
}

function parseLocalRoute(path: string | undefined): URL {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return new URL('/', 'http://route.invalid');
  return new URL(path, 'http://route.invalid');
}

function appendQueryAndHash(pathname: string, route: URL): string {
  return `${pathname}${route.search}${route.hash}`;
}

export function modulePath(module: ModuleSubdomain, sourcePath?: string): string {
  const route = parseLocalRoute(sourcePath);
  const path = route.pathname;

  if (module === 'qabul') {
    const pathname = path === '/qabul' || path.startsWith('/qabul/')
      ? path.slice('/qabul'.length) || '/'
      : path === '/' ? '/' : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'teacher') {
    const pathname = path === '/teacher' || path.startsWith('/teacher/')
      ? path.slice('/teacher'.length) || '/'
      : path === '/' || path.startsWith('/groups/') || path.startsWith('/students/') || path === '/tasks'
        ? path
        : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'publisher') {
    const pathname = path === '/publisher' || path.startsWith('/publisher/')
      ? path.slice('/publisher'.length) || '/'
      : path === '/' || /^\/(?:orders|books|accounts|reports)(?:\/|$)/.test(path)
        ? path
        : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'warehouse' || module === 'branch') {
    const prefix = `/${module}`;
    const known = module === 'warehouse'
      ? /^\/(?:requests|stock|print-orders|payments)(?:\/|$)/
      : /^\/(?:requests|stock|payments)(?:\/|$)/;
    const pathname = path === prefix || path.startsWith(`${prefix}/`)
      ? path.slice(prefix.length) || '/'
      : path === '/' || known.test(path)
        ? path
        : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'yurist') {
    const pathname = path === '/yurist' || path.startsWith('/yurist/')
      ? path.slice('/yurist'.length) || '/'
      : path === '/' || path === '/messages' ? path : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'accountant') {
    const pathname = path === '/accountant' || path.startsWith('/accountant/')
      ? path.slice('/accountant'.length) || '/'
      : path === '/finance' ? path : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'hr') {
    const pathname = path === '/hr' || path.startsWith('/hr/')
      ? path.slice('/hr'.length) || '/'
      : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'sotuv') {
    const pathname = path === '/sotuv' || path.startsWith('/sotuv/')
      ? path.slice('/sotuv'.length) || '/'
      : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'loyiha') {
    const pathname = path === '/loyiha' || path.startsWith('/loyiha/')
      ? path.slice('/loyiha'.length) || '/'
      : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'support') {
    const pathname = path === '/support' || path.startsWith('/support/')
      ? path.slice('/support'.length) || '/'
      : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'author') {
    const pathname = path === '/author' || path.startsWith('/author/')
      ? path.slice('/author'.length) || '/'
      : path === '/' || /^\/(?:placement|papers)(?:\/|$)/.test(path) ? path : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (module === 'examiner') {
    const stripped = path === '/admin' || path.startsWith('/admin/') ? path.slice('/admin'.length) || '/' : path;
    const pathname = stripped === '/examiner' || stripped.startsWith('/examiner/')
      ? stripped.slice('/examiner'.length) || '/'
      : /^\/(?:exam|tasks|settings)(?:\/|$)/.test(stripped) ? stripped : '/';
    return appendQueryAndHash(pathname, route);
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    return appendQueryAndHash(path.slice('/admin'.length) || '/', route);
  }
  if (path === '/' || ADMIN_SECTIONS.test(path)) return appendQueryAndHash(path, route);
  return appendQueryAndHash('/', route);
}

function applyRoute(target: URL, path: string): URL {
  const route = parseLocalRoute(path);
  target.pathname = route.pathname;
  target.search = route.search;
  target.hash = route.hash;
  return target;
}

export function moduleUrl(module: ModuleSubdomain, path = '/', role?: string | null): string {
  const prefix = hostPrefixFor(module, role);
  const configuredUrl = prefix !== module ? undefined : module === 'superadmin'
    ? import.meta.env.VITE_ADMIN_URL
    : module === 'manager'
      ? (import.meta.env as Record<string, string | undefined>).VITE_MANAGER_URL
      : module === 'qabul'
      ? import.meta.env.VITE_QABUL_URL
      : module === 'teacher'
        ? import.meta.env.VITE_TEACHER_URL
        : module === 'publisher'
          ? import.meta.env.VITE_PUBLISHER_URL
          : module === 'warehouse'
            ? (import.meta.env as Record<string, string | undefined>).VITE_WAREHOUSE_URL
            : module === 'branch'
              ? (import.meta.env as Record<string, string | undefined>).VITE_BRANCH_URL
              : module === 'yurist'
                ? (import.meta.env as Record<string, string | undefined>).VITE_YURIST_URL
                : module === 'accountant'
                  ? (import.meta.env as Record<string, string | undefined>).VITE_ACCOUNTANT_URL
                  : module === 'hr'
                    ? (import.meta.env as Record<string, string | undefined>).VITE_HR_URL
                    : module === 'support'
                    ? (import.meta.env as Record<string, string | undefined>).VITE_SUPPORT_URL
                    : module === 'sotuv'
                    ? (import.meta.env as Record<string, string | undefined>).VITE_SOTUV_URL
                    : module === 'loyiha'
                    ? (import.meta.env as Record<string, string | undefined>).VITE_LOYIHA_URL
                    : module === 'author'
                      ? (import.meta.env as Record<string, string | undefined>).VITE_AUTHOR_URL
                      : (import.meta.env as Record<string, string | undefined>).VITE_EXAMINER_URL;

  if (configuredUrl) {
    return applyRoute(new URL(configuredUrl), path).toString();
  }

  const target = new URL(window.location.href);
  target.hostname = `${prefix}.${baseHostname(window.location.hostname)}`;
  return applyRoute(target, path).toString();
}

/** Panel (superadmin./manager.) subdomenida ishlayaptimi. */
export function isPanelHost(hostname = window.location.hostname): boolean {
  return /^(?:superadmin|manager|boshmenejer)\./i.test(hostname);
}

/** Rolga mos panel subdomeni: menejer — `manager.`, qolgan panel xodimlari — `superadmin.`. */
export function panelModuleFor(role: string | null | undefined): 'superadmin' | 'manager' {
  return role === 'manager' || role === 'head_manager' ? 'manager' : 'superadmin';
}

/** Panel yo'li: panel subdomenida '/admin' prefiksi olib tashlanadi. */
export function panelPath(path: string): string {
  const onAdminHost = isPanelHost() || /^examiner\./i.test(window.location.hostname);
  return onAdminHost ? path.replace(/^\/admin\/?/, '/') : path;
}

/** Rolning o'z moduli (kirgandan keyin shu subdomenga o'tadi). */
export function moduleForRole(role: string | null | undefined): ModuleSubdomain {
  switch (role) {
    case 'yurist': return 'yurist';
    case 'accountant':
    case 'chief_accountant': return 'accountant';
    case 'hr': return 'hr';
    case 'support_teacher': return 'support';
    case 'sales': return 'sotuv';
    case 'project_manager': return 'loyiha';
    case 'author': return 'author';
    case 'teacher': return 'teacher';
    case 'warehouse': return 'warehouse';
    case 'branch': return 'branch';
    case 'tablet': return 'qabul';
    case 'examiner': return 'examiner';
    case 'publisher': return 'publisher';
    case 'manager':
    case 'head_manager': return 'manager';
    default: return 'superadmin';
  }
}

/** Modul himoyalari bilan bir xil qoida: rol shu modulga kira oladimi (superadmin — hammasiga). */
export function canEnterModule(role: string | null | undefined, module: ModuleSubdomain): boolean {
  if (!role) return false;
  if (role === 'superadmin') return true;
  if (module === 'yurist') return role === 'yurist' || role === 'manager' || role === 'head_manager';
  return moduleForRole(role) === module;
}

const MODULES: readonly string[] = ['superadmin', 'manager', 'qabul', 'teacher', 'publisher', 'examiner', 'warehouse', 'branch', 'yurist', 'accountant', 'hr', 'support', 'author', 'sotuv', 'loyiha'];
export function isModuleName(value: string | null | undefined): value is ModuleSubdomain {
  return Boolean(value && MODULES.includes(value));
}

/** HR moduli ichidagi yo'l: `hr.` subdomenida ildizdan, asosiy saytda `/hr` ostida. */
export function hrPath(path: string): string {
  return isModuleSubdomain('hr') ? path : `/hr${path === '/' ? '' : path}`;
}
