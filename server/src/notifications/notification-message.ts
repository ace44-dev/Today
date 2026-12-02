/** O'zbekiston raqamini "998901234567" ko'rinishiga keltiradi; yaroqsiz bo'lsa null. */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (digits.length === 9) return `998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return digits;
  return null;
}

export interface DebtMessageInput {
  centerName: string;
  studentName: string;
  groups: string;
  debt: number;
}

/** Ota-onaga to'lov eslatmasi matni (qisqa, odatiy SMS'ga yaqin). */
export function buildDebtMessage(input: DebtMessageInput): string {
  const amount = String(Math.round(input.debt)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (
    `Hurmatli ota-ona! ${input.studentName} uchun ${input.groups} bo'yicha ` +
    `${amount} so'm to'lov qarzi bor. Iltimos, to'lovni amalga oshiring. ${input.centerName}`
  );
}
