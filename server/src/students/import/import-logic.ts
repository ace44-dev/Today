import {
  INTAKE_DISTRICTS, INTAKE_GRADES, INTAKE_MEDIUMS, INTAKE_SOURCES, formatUzPhone,
} from '../intake-extract.service.js';

/** Excel ustuni moslanadigan anketa maydonlari (DTO kalitlari bilan bir xil). */
export const IMPORT_FIELDS = [
  'full_name', 'phone1', 'phone2', 'birth_date', 'district', 'mahalla', 'street', 'house_no', 'school',
  'grade', 'father_name', 'father_phone', 'mother_name', 'mother_phone', 'courses', 'medium', 'source',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export const IMPORT_FIELD_LABELS: Record<ImportField, string> = {
  full_name: 'Ism-familiya', phone1: 'Asosiy telefon', phone2: 'Qöşimça telefon', birth_date: 'Tuğilgan sana',
  district: 'Tuman / şahar', mahalla: 'Mahalla', street: 'Köça', house_no: 'Uy raqami', school: 'Maktab / öqiş joyi',
  grade: 'Sinf', father_name: 'Otasi (ism)', father_phone: 'Otasi telefoni', mother_name: 'Onasi (ism)',
  mother_phone: 'Onasi telefoni', courses: 'Kurs(lar)', medium: 'Ta’lim tili', source: 'Qayerdan eşitgan',
};

/** Normallashtirilgan qator: DTO (`CreateStudentIntakeDto`) shaklida. */
export type ImportedRow = {
  full_name: string;
  phone1?: string;
  extra_phones?: string[];
  birth_date?: string;
  district?: string;
  mahalla?: string;
  street?: string;
  house_no?: string;
  school?: string;
  grade?: string;
  father_name?: string;
  father_phone?: string;
  mother_name?: string;
  mother_phone?: string;
  courses?: string[];
  medium?: string;
  source?: string;
};

const CYRILLIC: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'x', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sh',
  ъ: '', ы: 'i', ь: '', э: 'e', ю: 'yu', я: 'ya', ў: 'o', қ: 'q', ғ: 'g', ҳ: 'h',
};

/** Kirill → lotin (o'zbek/rus). Boshqa belgilar o'zgarmaydi. */
export function toLatin(value: string): string {
  return value.replace(/[\u0400-\u04ff]/g, (ch) => {
    const lower = ch.toLowerCase();
    const mapped = CYRILLIC[lower];
    if (mapped === undefined) return ch;
    return ch === lower ? mapped : mapped.charAt(0).toUpperCase() + mapped.slice(1);
  });
}

/** Solishtirish kaliti: kichik harf, lotin, ilovaning ç ş ö ğ harflari va apostroflar tekislanadi. */
export function foldKey(value: string): string {
  return toLatin(String(value ?? '')).toLowerCase()
    .replace(/ç/g, 'ch').replace(/ş/g, 'sh').replace(/ö/g, 'o').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/['’‘ʻʼ`´]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Ism: kirill bo'lsa lotinga, har so'z bosh harf bilan. */
export function cleanName(value: string): string {
  const text = toLatin(value).replace(/\s+/g, ' ').trim();
  return text.split(' ').map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : word)).join(' ');
}

/** Bir katakdagi bir nechta telefonni ajratadi (vergul, nuqtali vergul, "/" va qator uzilishi). */
export function splitPhones(value: string): string[] {
  const out: string[] = [];
  for (const part of value.split(/[,;/\n]|\s{2,}|\sva\s/i)) {
    const phone = formatUzPhone(part);
    if (phone && !out.includes(phone)) out.push(phone);
  }
  if (out.length === 0) {
    const whole = formatUzPhone(value);
    if (whole) out.push(whole);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Sana: Excel raqami, ISO, dd.mm.yyyy, dd/mm/yyyy. Natija YYYY-MM-DD yoki "". */
export function parseBirthDate(value: string | number | Date | null | undefined, now = new Date()): string {
  const maxYear = now.getUTCFullYear();
  const inRange = (y: number, m: number, d: number) => {
    if (y < 1950 || y > maxYear || m < 1 || m > 12 || d < 1 || d > 31) return '';
    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) return '';
    return `${y}-${pad(m)}-${pad(d)}`;
  };
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : inRange(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  if (typeof value === 'number') {
    if (value > 10000 && value < 80000) {
      const date = new Date(Date.UTC(1899, 11, 30) + value * 86400000);
      return inRange(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
    }
    return '';
  }
  const text = String(value ?? '').trim();
  if (!text) return '';
  let match = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/.exec(text);
  if (match) return inRange(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{1,2})[-./\s](\d{1,2})[-./\s](\d{4})/.exec(text);
  if (match) return inRange(Number(match[3]), Number(match[2]), Number(match[1]));
  match = /^(\d{1,2})[-./](\d{1,2})[-./](\d{2})$/.exec(text);
  if (match) {
    const yy = Number(match[3]);
    return inRange(yy > maxYear % 100 ? 1900 + yy : 2000 + yy, Number(match[2]), Number(match[1]));
  }
  return '';
}

export function normalizeGrade(value: string): string {
  const text = foldKey(value);
  if (!text) return '';
  if (/talaba|student|studen|kurs/.test(text) && !/sinf/.test(text)) return 'Talaba';
  if (/bitir|tamomla|vypusk|okonch/.test(text)) return 'Maktabni tamomlagan';
  const match = /\b(\d{1,2})\b/.exec(text);
  if (match) {
    const grade = Number(match[1]);
    if (grade >= 1 && grade <= 11) return `${grade}-sinf`;
  }
  return '';
}

const DISTRICT_KEYS = INTAKE_DISTRICTS.map((name) => ({ name, key: foldKey(name).replace(/\b(tumani|shahri|sahri)\b/g, '').replace(/\s+/g, ' ').trim() }));

export function normalizeDistrict(value: string): string {
  const text = foldKey(value);
  if (!text) return '';
  const wantsDistrict = /tuman|rayon|district/.test(text);
  const base = text.replace(/\b(tumani|tuman|shahri|shahar|sahri|rayon|district|city|gorod|t)\b/g, '').replace(/\s+/g, ' ').trim();
  if (!base) return '';
  const hits = DISTRICT_KEYS.filter((item) => item.key === base || item.key.startsWith(`${base} `) || base.startsWith(`${item.key} `));
  if (hits.length === 0) return '';
  if (hits.length === 1) return hits[0].name;
  const preferred = hits.find((item) => (wantsDistrict ? item.name.includes('tumani') : item.name.includes('ahri')));
  return (preferred ?? hits[0]).name;
}

export function normalizeMedium(value: string): string {
  const text = foldKey(value);
  if (!text) return '';
  if (/^(uz|ozbek|uzbek|uzb|o zbek)/.test(text)) return INTAKE_MEDIUMS[0];
  if (/^(ru|rus|russian|russkiy|ruscha)/.test(text)) return INTAKE_MEDIUMS[1];
  return '';
}

export function normalizeSource(value: string): string {
  const text = foldKey(value);
  if (!text) return '';
  if (/telegram|tg\b|telega/.test(text)) return INTAKE_SOURCES[0];
  if (/insta|\big\b/.test(text)) return INTAKE_SOURCES[1];
  if (/\btv\b|televid|televizor|telekanal/.test(text)) return INTAKE_SOURCES[2];
  if (/dost|tanish|sovet|reklama dost|friend|drug/.test(text)) return INTAKE_SOURCES[3];
  return '';
}

/** Katalogdagi kurs nomlari bo'yicha moslash; topilmaganlar `unknown` da qaytadi (AI'ga beriladi). */
export function matchCourses(value: string, catalog: string[]): { courses: string[]; unknown: string[] } {
  const courses: string[] = [];
  const unknown: string[] = [];
  const keyed = catalog.map((name) => ({ name, key: foldKey(name) }));
  for (const token of value.split(/[,;/\n+]|\sva\s/i).map((part) => part.trim()).filter(Boolean)) {
    const key = foldKey(token);
    if (!key) continue;
    let hits = keyed.filter((item) => item.key === key);
    if (hits.length === 0) {
      const alias = /^(ingliz|english|eng|angliy)/.test(key) ? keyed.filter((item) => item.key === 'general english') : [];
      hits = alias.length ? alias : keyed.filter((item) => item.key.startsWith(key) && key.length >= 4);
    }
    if (hits.length === 1) {
      if (!courses.includes(hits[0].name)) courses.push(hits[0].name);
    } else {
      unknown.push(token);
    }
  }
  return { courses, unknown };
}

const text200 = (value: string, max = 200) => value.replace(/\s+/g, ' ').trim().slice(0, max);

export type ImportContext = { catalog: string[]; now?: Date };
export type ImportResult = {
  row: ImportedRow;
  /** Odam tekshirishi kerak bo'lgan, avtomatik tuzatilmagan joylar. */
  issues: string[];
  /** AI'dan so'ralishi mumkin bo'lgan qiymatlar (maydon → xom matn). */
  unresolved: Array<{ field: 'district' | 'grade' | 'courses' | 'medium' | 'source'; raw: string }>;
};

/** Bitta Excel qatorini (maydon → xom katak matni) anketa shakliga keltiradi. */
export function normalizeRow(raw: Partial<Record<ImportField, string | number | Date | null>>, context: ImportContext): ImportResult {
  const issues: string[] = [];
  const unresolved: ImportResult['unresolved'] = [];
  const str = (field: ImportField) => {
    const value = raw[field];
    if (value === null || value === undefined) return '';
    return value instanceof Date ? value.toISOString() : String(value).trim();
  };

  const row: ImportedRow = { full_name: cleanName(str('full_name')).slice(0, 200) };
  if (!row.full_name) issues.push('Ism-familiya yöq');

  const phones = splitPhones(str('phone1'));
  const phone2 = splitPhones(str('phone2'));
  if (str('phone1') && phones.length === 0) issues.push('Telefon tuşunarsiz');
  const all = [...new Set([...phones, ...phone2])];
  if (all[0]) row.phone1 = all[0];
  if (all.length > 1) row.extra_phones = all.slice(1, 4);

  for (const [field, label] of [['father_phone', 'Otasi telefoni'], ['mother_phone', 'Onasi telefoni']] as const) {
    const given = str(field);
    if (!given) continue;
    const phone = splitPhones(given)[0];
    if (phone) row[field] = phone;
    else issues.push(`${label} tuşunarsiz`);
  }

  const birthRaw = raw.birth_date;
  if (birthRaw !== null && birthRaw !== undefined && String(birthRaw).trim() !== '') {
    const birth = parseBirthDate(birthRaw as string | number | Date, context.now);
    if (birth) row.birth_date = birth;
    else issues.push('Tuğilgan sana tuşunarsiz');
  }

  const district = str('district');
  if (district) {
    const found = normalizeDistrict(district);
    if (found) row.district = found;
    else unresolved.push({ field: 'district', raw: district });
  }
  const grade = str('grade');
  if (grade) {
    const found = normalizeGrade(grade);
    if (found) row.grade = found;
    else unresolved.push({ field: 'grade', raw: grade });
  }
  const medium = str('medium');
  if (medium) {
    const found = normalizeMedium(medium);
    if (found) row.medium = found;
    else unresolved.push({ field: 'medium', raw: medium });
  }
  const source = str('source');
  if (source) {
    const found = normalizeSource(source);
    if (found) row.source = found;
    else unresolved.push({ field: 'source', raw: source });
  }
  const courses = str('courses');
  if (courses) {
    const { courses: found, unknown } = matchCourses(courses, context.catalog);
    if (found.length) row.courses = found;
    for (const token of unknown) unresolved.push({ field: 'courses', raw: token });
  }

  for (const field of ['mahalla', 'street', 'house_no', 'school', 'father_name', 'mother_name'] as const) {
    const value = str(field);
    if (!value) continue;
    row[field] = field === 'father_name' || field === 'mother_name' ? cleanName(value).slice(0, 200) : text200(value, field === 'house_no' ? 80 : 200);
  }
  return { row, issues, unresolved };
}

/** Sarlavha so'ziga qarab ustunni moslash (AI ishlamaganda zaxira). */
export function heuristicField(header: string): ImportField | '' {
  const h = foldKey(header);
  if (!h) return '';
  const has = (re: RegExp) => re.test(h);
  if (has(/ota.*(tel|nomer|raqam|phone)|(tel|nomer|raqam|phone).*ota|otasi tel|father.*phone/)) return 'father_phone';
  if (has(/ona.*(tel|nomer|raqam|phone)|(tel|nomer|raqam|phone).*ona|onasi tel|mother.*phone/)) return 'mother_phone';
  if (has(/ota.*(ism|fio|f i o)|otasi|father/)) return 'father_name';
  if (has(/ona.*(ism|fio|f i o)|onasi|mother/)) return 'mother_name';
  if (has(/qoshimcha|2 tel|ikkinchi|dopolnit|phone ?2|tel ?2/)) return 'phone2';
  if (has(/tel|nomer|raqam|phone|telefon|nomeri/)) return 'phone1';
  if (has(/tugilgan|tugulgan|birth|data rozh|sana|yosh|tug/)) return 'birth_date';
  if (has(/tuman|shahar|rayon|district|hudud|viloyat/)) return 'district';
  if (has(/mahalla|mfy/)) return 'mahalla';
  if (has(/kocha|ulica|street|manzil|adres/)) return 'street';
  if (has(/uy |uy$|house|dom|kv|xonadon/)) return 'house_no';
  if (has(/maktab|school|universitet|oqish joyi|litsey|texnikum|muassasa/)) return 'school';
  if (has(/sinf|class|klass|kurs raqam|daraja/)) return 'grade';
  if (has(/kurs|fan|course|yonalish|predmet|yo nalish/)) return 'courses';
  if (has(/til|language|yazik|medium|talim tili/)) return 'medium';
  if (has(/qayerdan|manba|source|istochnik|eshit/)) return 'source';
  if (has(/ism|familiya|fio|f i o|f i sh|name|ismi|fish|o quvchi|oquvchi/)) return 'full_name';
  return '';
}
