/** Matn ichidagi formulalarni ajratadi: `$x^2$` (qator ichida), `$$...$$` (alohida qatorda), `\$` (oddiy dollar belgisi). */
export type MathPart = { type: 'text'; value: string } | { type: 'math'; value: string; display: boolean };

const isSpace = (ch: string | undefined) => ch === undefined || /\s/.test(ch);

/**
 * "5$ va 6$" kabi narx yozuvi formula bo'lib ketmasligi uchun qator ichidagi `$...$` faqat ochuvchi `$` dan keyin
 * va yopuvchi `$` dan oldin bo'sh joy bo'lmasa, yopuvchi `$` dan keyin raqam kelmasa formula hisoblanadi.
 */
export function splitMath(input: string): MathPart[] {
  const parts: MathPart[] = [];
  let text = '';
  const flush = () => { if (text) { parts.push({ type: 'text', value: text }); text = ''; } };
  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if (ch === '\\' && input[i + 1] === '$') { text += '$'; i += 2; continue; }
    if (ch !== '$') { text += ch; i += 1; continue; }
    if (input[i + 1] === '$') {
      const end = input.indexOf('$$', i + 2);
      const body = end === -1 ? '' : input.slice(i + 2, end).trim();
      if (end !== -1 && body) { flush(); parts.push({ type: 'math', value: body, display: true }); i = end + 2; continue; }
      text += '$$'; i += 2; continue;
    }
    if (!isSpace(input[i + 1])) {
      let end = i + 1;
      while (end < input.length && input[end] !== '\n') {
        if (input[end] === '\\') { end += 2; continue; }
        if (input[end] === '$') break;
        end += 1;
      }
      if (input[end] === '$' && !isSpace(input[end - 1]) && !/\d/.test(input[end + 1] ?? '')) {
        flush(); parts.push({ type: 'math', value: input.slice(i + 1, end), display: false }); i = end + 1; continue;
      }
    }
    text += '$'; i += 1;
  }
  flush();
  return parts;
}

export const hasMath = (input: string) => splitMath(input).some((part) => part.type === 'math');
