/** Ariza: telefon va ism tozalash (sof mantiq). */

/** +998XXXXXXXXX ko'rinishiga keltiradi; yaroqsiz bo'lsa null. */
export function normalizeUzPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return null;
}

/** "Familiya Ism Sharif" → karta maydonlari. Bitta so'z bo'lsa familiya va ism bir xil bo'ladi. */
export function splitFullName(fullName: string): { lastName: string; firstName: string; middleName: string | null } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const lastName = parts[0] ?? '';
  return { lastName, firstName: parts[1] ?? lastName, middleName: parts.length > 2 ? parts.slice(2).join(' ') : null };
}
