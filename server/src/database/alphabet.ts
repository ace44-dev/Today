/**
 * Yangi o'zbek alifbosi: G‘→Ğ, O‘→Ö, Sh→Ş, Ch→Ç.
 * Faqat bazadagi o'zbekcha matnlarni bir martalik o'tkazish uchun (migratsiya).
 * Ingliz/kod so'zlari (school, check, ...) sh/ch bo'yicha o'zgarmaydi.
 */
const ENGLISH = new Set([
  'english', 'school', 'schools', 'check', 'checks', 'teacher', 'teachers', 'chat', 'cash', 'change', 'branch',
  'dashboard', 'which', 'such', 'much', 'each', 'should', 'short', 'shop', 'shows', 'ship', 'sheet', 'search',
  'schedule', 'publisher', 'published', 'charset', 'cache', 'hash', 'push', 'wish', 'child', 'children', 'choose',
  'shape', 'shared', 'british', 'tashkent', 'march', 'lunch', 'rich', 'speech', 'watching', 'finished',
]);
const APOS = "['‘ʻ’`]";
const MARK_RE = new RegExp(`([oOgG])${APOS}(?=[A-Za-z])`, 'g');
const WORD_RE = /[A-Za-z][A-Za-z‘ʻ’'`]*[A-Za-z]|[A-Za-z]/g;

const caseMap = (to: string) => (m: string): string =>
  m === m.toUpperCase() && m.length > 1 ? to.toUpperCase() : m[0] === m[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;

function convertWord(word: string): string {
  const bare = word.toLowerCase().replace(/[‘ʻ’'`]/g, '');
  let w = word.replace(MARK_RE, (_m, ch: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' })[ch] as string);
  if (!ENGLISH.has(bare) && !/[a-z][A-Z]/.test(word)) {
    w = w.replace(/sh/gi, caseMap('ş')).replace(/ch/gi, caseMap('ç'));
  }
  return w;
}

/** Matnni yangi alifboga o'giradi (idempotent: allaqachon o'tgan matnga tegmaydi). */
export function toNewAlphabet(text: string): string {
  return text.replace(WORD_RE, convertWord);
}

/** JSON ichidagi hamma satr qiymatlarini o'giradi (kalitlarga tegmaydi). */
export function toNewAlphabetDeep<T>(value: T): T {
  if (typeof value === 'string') return toNewAlphabet(value) as unknown as T;
  if (Array.isArray(value)) return value.map((v) => toNewAlphabetDeep(v)) as unknown as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, toNewAlphabetDeep(v)])) as unknown as T;
  }
  return value;
}
