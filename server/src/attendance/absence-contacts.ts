/** O'quvchi anketasidagi qo'shimcha raqamlar: o'quvchining o'zi, otasi va onasi uchun. */
export type ExtraPhones = { student?: string[]; father?: string[]; mother?: string[] };

export type AbsenceContact = { label: string; phone: string };

type Source = {
  phone1?: string | null;
  phone2?: string | null;
  fatherPhone?: string | null;
  motherPhone?: string | null;
  fatherName?: string | null;
  motherName?: string | null;
  extra?: ExtraPhones | null;
};

const digits = (phone: string) => phone.replace(/\D/g, '');

/**
 * Kelmagan o'quvchiga qo'ng'iroq qilish uchun raqamlar: avval o'quvchining o'zi, keyin ota va ona.
 * Anketada yozilgan hamma raqam (asosiy va qo'shimcha) chiqadi, bir xil raqam ikki marta chiqmaydi.
 */
export function absenceContacts(source: Source): AbsenceContact[] {
  const father = source.fatherName?.trim() ? `Ota (${source.fatherName.trim()})` : 'Ota';
  const mother = source.motherName?.trim() ? `Ona (${source.motherName.trim()})` : 'Ona';
  const candidates: Array<[string, Array<string | null | undefined>]> = [
    ['O‘zi', [source.phone1, source.phone2, ...(source.extra?.student ?? [])]],
    [father, [source.fatherPhone, ...(source.extra?.father ?? [])]],
    [mother, [source.motherPhone, ...(source.extra?.mother ?? [])]],
  ];
  const seen = new Set<string>();
  const result: AbsenceContact[] = [];
  for (const [label, phones] of candidates) {
    for (const raw of phones) {
      const phone = raw?.trim();
      if (!phone) continue;
      const key = digits(phone).slice(-9);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push({ label, phone });
    }
  }
  return result;
}
