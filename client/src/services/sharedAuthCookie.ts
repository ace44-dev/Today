const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function sharedDomain(): string | null {
  const hostname = window.location.hostname.toLowerCase();
  const configuredDomain = import.meta.env.VITE_AUTH_COOKIE_DOMAIN?.trim().replace(/^\./, '');

  if (configuredDomain) return configuredDomain;
  if (hostname === 'localhost' || hostname.endsWith('.localhost')) return 'localhost';
  if (hostname === '127.0.0.1.nip.io' || hostname.endsWith('.127.0.0.1.nip.io')) {
    return '127.0.0.1.nip.io';
  }

  return null;
}

export function readSharedCookie(key: string): string | null {
  const prefix = `${key}=`;
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

export function writeSharedCookie(key: string, value: string): void {
  const domain = sharedDomain();
  const domainAttribute = domain ? `; Domain=${domain}` : '';
  const secureAttribute = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${key}=${encodeURIComponent(value)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${domainAttribute}${secureAttribute}`;
}

export function removeSharedCookie(key: string): void {
  const domain = sharedDomain();
  const domainAttribute = domain ? `; Domain=${domain}` : '';
  document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax${domainAttribute}`;
}
