const TINTS = 6;
/** Fan/guruh nomiga qarab doimiy rang indeksi (td-tint-0…5). */
export function tintOf(text: string) { let hash = 0; for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) % 997; return hash % TINTS; }
export function abbrOf(text: string) { return text.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase(); }
