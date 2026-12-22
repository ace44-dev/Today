import { cleanName, foldKey, parseBirthDate, splitPhones, toLatin } from '../students/import/import-logic.js';

/** Excel ustuni moslanadigan xodim maydonlari. */
export const HR_IMPORT_FIELDS = [
  'full_name', 'last_name', 'first_name', 'middle_name', 'filial', 'department', 'position', 'phone', 'email',
  'birth_date', 'gender', 'passport_series', 'pinfl', 'hire_date', 'status', 'pay_type', 'pay_amount', 'address',
] as const;
export type HrImportField = (typeof HR_IMPORT_FIELDS)[number];

export const HR_IMPORT_LABELS: Record<HrImportField, string> = {
  full_name: 'F.I.O (bitta katakda)', last_name: 'Familiya', first_name: 'Ism', middle_name: 'Otasining ismi',
  filial: 'Filial', department: 'Bo‘lim', position: 'Lavozim', phone: 'Telefon', email: 'Email',
  birth_date: 'Tuğilgan sana', gender: 'Jins', passport_series: 'Pasport seriyasi', pinfl: 'PINFL',
  hire_date: 'Iş boşlagan sana', status: 'Holat', pay_type: 'Iş haqi turi', pay_amount: 'Iş haqi', address: 'Manzil',
};

export const EMPLOYEE_STATUSES = ['active', 'probation', 'leave', 'dismissed'] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export const PAY_TYPES = ['monthly', 'daily', 'hourly'] as const;
export type PayType = (typeof PAY_TYPES)[number];

export type ImportedEmployee = {
  last_name: string;
  first_name: string;
  middle_name?: string;
  filial?: string;
  department?: string;
  position?: string;
  phone?: string;
  email?: string;
  birth_date?: string;
  gender?: 'male' | 'female';
  passport_series?: string;
  pinfl?: string;
  hire_date?: string;
  status: EmployeeStatus;
  pay_type: PayType;
  pay_amount: number;
  address?: string;
};

export type HrImportResult = { row: ImportedEmployee; issues: string[] };
type Cell = string | number | Date | null | undefined;

const text = (value: Cell): string => (value === null || value === undefined ? '' : value instanceof Date ? '' : String(value).trim());

/** "Familiya Ism Otasining ismi" (HR Hub tartibi). 2 so'z — familiya va ism; 3 va undan ko'p — qolgani otasining ismi. */
export function splitFullName(value: string): { last: string; first: string; middle: string } {
  const parts = cleanName(value).split(' ').filter(Boolean);
  if (parts.length === 0) return { last: '', first: '', middle: '' };
  if (parts.length === 1) return { last: parts[0], first: '', middle: '' };
  return { last: parts[0], first: parts[1], middle: parts.slice(2).join(' ') };
}

export function normalizeStatus(value: string): EmployeeStatus | '' {
  const key = foldKey(value);
  if (!key) return '';
  if (/(boshat|bosat|uvol|dismiss|ishdan ket)/.test(key) || key.includes('boshatil')) return 'dismissed';
  if (/(sinov|probation|ispit)/.test(key)) return 'probation';
  if (/(tatil|otpusk|leave|dekret)/.test(key)) return 'leave';
  if (/(faol|aktiv|active|ishlay|rabot)/.test(key)) return 'active';
  return '';
}

export function normalizePayType(value: string): PayType | '' {
  const key = foldKey(value);
  if (!key) return '';
  if (/(oylik|monthly|mesyach|^oy)/.test(key)) return 'monthly';
  if (/(kunlik|daily|dnevn|^kun)/.test(key)) return 'daily';
  if (/(soatlik|hourly|pochas|^soat)/.test(key)) return 'hourly';
  return '';
}

export function normalizeGender(value: string): 'male' | 'female' | '' {
  const key = foldKey(value);
  if (!key) return '';
  if (/^(erkak|e$|m$|male|man$|muj)/.test(key)) return 'male';
  if (/^(ayol|a$|f$|female|woman|jen|qiz)/.test(key)) return 'female';
  return '';
}

/** "3 500 000", "3,5 mln", "1.200.000 so'm" → butun son. Tushunib bo'lmasa null. */
export function parseMoney(value: Cell): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  const raw = text(value).toLowerCase();
  if (!raw) return null;
  const mln = /(mln|million|млн)/.test(raw);
  const thousand = /(ming|тыс|k\b)/.test(raw);
  const digits = raw.replace(/[^0-9.,]/g, '');
  if (!digits) return null;
  let num: number;
  if ((mln || thousand) && /[.,]\d{1,2}$/.test(digits)) num = Number(digits.replace(',', '.'));
  else num = Number(digits.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(mln ? num * 1_000_000 : thousand ? num * 1000 : num);
}

const digitsOnly = (value: string) => value.replace(/\D/g, '');

export function normalizeEmployeeRow(raw: Partial<Record<HrImportField, Cell>>): HrImportResult {
  const issues: string[] = [];
  let last = cleanName(text(raw.last_name));
  let first = cleanName(text(raw.first_name));
  let middle = cleanName(text(raw.middle_name));
  const full = text(raw.full_name);
  if (full && (!last || !first)) {
    const split = splitFullName(full);
    last = last || split.last;
    first = first || split.first;
    middle = middle || split.middle;
  }
  if (last && !first) issues.push('Ism körsatilmagan');

  const phones = splitPhones(text(raw.phone));
  if (text(raw.phone) && phones.length === 0) issues.push('Telefon raqami notöğri');

  const email = text(raw.email).toLowerCase();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  if (email && !emailOk) issues.push('Email notöğri');

  const birth = parseBirthDate(raw.birth_date as string | number | Date | null | undefined);
  if (text(raw.birth_date) && !birth && !(raw.birth_date instanceof Date)) issues.push('Tuğilgan sana tuşunilmadi');
  const hire = parseBirthDate(raw.hire_date as string | number | Date | null | undefined);
  if (text(raw.hire_date) && !hire && !(raw.hire_date instanceof Date)) issues.push('Iş boşlagan sana tuşunilmadi');

  const pinfl = digitsOnly(text(raw.pinfl));
  if (text(raw.pinfl) && pinfl.length !== 14) issues.push('PINFL 14 ta raqam bölişi kerak');

  const statusText = text(raw.status);
  const status = normalizeStatus(statusText) || 'active';
  if (statusText && !normalizeStatus(statusText)) issues.push(`Holat “${statusText}” tuşunilmadi (Faol deb olindi)`);

  const payTypeText = text(raw.pay_type);
  const payType = normalizePayType(payTypeText) || 'monthly';
  if (payTypeText && !normalizePayType(payTypeText)) issues.push(`Ish haqi turi “${payTypeText}” tuşunilmadi (Oylik deb olindi)`);

  const moneyText = text(raw.pay_amount);
  const money = parseMoney(raw.pay_amount);
  if (moneyText && money === null) issues.push('Iş haqi tuşunilmadi');

  const gender = normalizeGender(text(raw.gender));
  const passport = toLatin(text(raw.passport_series)).toUpperCase().replace(/\s+/g, '');

  const row: ImportedEmployee = {
    last_name: last,
    first_name: first,
    status,
    pay_type: payType,
    pay_amount: money ?? 0,
  };
  if (middle) row.middle_name = middle;
  if (text(raw.filial)) row.filial = text(raw.filial);
  if (text(raw.department)) row.department = text(raw.department);
  if (text(raw.position)) row.position = text(raw.position);
  if (phones[0]) row.phone = phones[0];
  if (email && emailOk) row.email = email;
  if (birth) row.birth_date = birth;
  if (hire) row.hire_date = hire;
  if (gender) row.gender = gender;
  if (passport) row.passport_series = passport.slice(0, 20);
  if (pinfl.length === 14) row.pinfl = pinfl;
  if (text(raw.address)) row.address = text(raw.address).slice(0, 300);
  return { row, issues };
}

/** Sarlavha so'zlaridan ustunni taxmin qilish (AI ishlamasa). */
export function hrHeuristicField(header: string): HrImportField | '' {
  const key = foldKey(header);
  if (!key) return '';
  if (/^(f i o|f i sh|fio|fish|ism familiya|familiya ism|xodim|sotrudnik|full name|name)( |$)/.test(key) && !/otasi/.test(key)) return 'full_name';
  if (/^(familiya|familya|last name|surname)/.test(key)) return 'last_name';
  if (/^(ism|imya|first name|name)$/.test(key)) return 'first_name';
  if (/(otasining|otasi|otchestvo|middle)/.test(key)) return 'middle_name';
  if (/(filial|branch)/.test(key)) return 'filial';
  if (/(bolim|otdel|department)/.test(key)) return 'department';
  if (/(lavozim|doljnost|position|kasb)/.test(key)) return 'position';
  if (/(telefon|tel|phone|raqam)/.test(key)) return 'phone';
  if (/(email|e mail|pochta)/.test(key)) return 'email';
  if (/(tugilgan|tugulgan|birth|rojd|^dr)/.test(key)) return 'birth_date';
  if (/(jins|gender|^pol$)/.test(key)) return 'gender';
  if (/(pasport|passport|seriya)/.test(key)) return 'passport_series';
  if (/(pinfl|jshshir)/.test(key)) return 'pinfl';
  if (/(ish boshlagan|boshlagan|hire|priem|priyat|ishga kirgan|ish boshlash)/.test(key)) return 'hire_date';
  if (/(ish haqi turi|haq turi|pay type|tip oplat)/.test(key)) return 'pay_type';
  if (/(ish haqi|oylik|maosh|salary|zarplat|oklad|stavka)/.test(key)) return 'pay_amount';
  if (/(holat|status|xolat)/.test(key)) return 'status';
  if (/(manzil|adres|address)/.test(key)) return 'address';
  return '';
}
