export type ModuleSubdomain = 'admin' | 'qabul';

export function isModuleSubdomain(module: ModuleSubdomain): boolean {
  return window.location.hostname.toLowerCase().startsWith(`${module}.`);
}

export function modulePath(module: ModuleSubdomain, sourcePath?: string): string {
  void module;
  return sourcePath?.startsWith('/admin') ? sourcePath.slice('/admin'.length) || '/' : '/';
}

export function moduleUrl(module: ModuleSubdomain, path = '/'): string {
  const configuredUrl = module === 'admin'
    ? import.meta.env.VITE_ADMIN_URL
    : import.meta.env.VITE_QABUL_URL;
  if (configuredUrl) return new URL(path, configuredUrl).toString();

  const hostname = window.location.hostname.toLowerCase();
  const baseHostname = hostname.replace(/^(admin|qabul)\./, '');
  const targetHostname = `${module}.${baseHostname}`;
  const target = new URL(window.location.href);
  target.hostname = targetHostname;
  target.pathname = path;
  target.search = '';
  target.hash = '';
  return target.toString();
}

/** Panel yo'li: admin./qabul. subdomenida '/admin' prefiksi olib tashlanadi. */
export function panelPath(path: string): string {
  const hostname = window.location.hostname.toLowerCase();
  const onSubdomain = hostname.startsWith('admin.') || hostname.startsWith('qabul.');
  return onSubdomain ? path.replace(/^\/admin\/?/, '/') : path;
}
