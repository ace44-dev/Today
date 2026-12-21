const COOKIE_MAX_AGE = 60 * 60 * 24 * 7;

function sharedDomain(): string | null {
  const hostname = window.location.hostname.toLowerCase().replace(/\.$/, '');
  const configuredDomain = import.meta.env.VITE_AUTH_COOKIE_DOMAIN?.trim().replace(/^\./, '');

  if (configuredDomain) return configuredDomain;
  const baseHostname = hostname.replace(/^(superadmin|manager|admin|qabul|teacher|publisher|examiner|warehouse|branch|yurist|accountant|hr|support|author)\./, '');
  if (baseHostname === 'localhost' || baseHostname.endsWith('.localhost') || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(baseHostname)) return null;
  if (baseHostname.includes('.')) return baseHostname;

  return null;
}

export function readSharedCookie(key: string): string | null {
  const prefix = `${key}=`;
  const entry = document.cookie.split('; ').filter((cookie) => cookie.startsWith(prefix)).at(-1);
  if (!entry) return null;
  try {
    return decodeURIComponent(entry.slice(prefix.length));
  } catch {
    return null;
  }
}

export function writeSharedCookie(key: string, value: string): void {
  const domain = sharedDomain();
  const domainAttribute = domain ? `; Domain=${domain}` : '';
  const secureAttribute = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax${secureAttribute}`;
  document.cookie = `${key}=${encodeURIComponent(value)}; Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${domainAttribute}${secureAttribute}`;
}

export function removeSharedCookie(key: string): void {
  const domain = sharedDomain();
  const domainAttribute = domain ? `; Domain=${domain}` : '';
  const secureAttribute = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax${secureAttribute}`;
  document.cookie = `${key}=; Path=/; Max-Age=0; SameSite=Lax${domainAttribute}${secureAttribute}`;
}
