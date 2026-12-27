import ExcelJS from 'exceljs';

/** Shablon ustunlari: mavjud Excel o'qish (parseSheetRows) shu nomlarni taniydi. */
export const TEMPLATE_HEADERS = ['Savol', 'A', 'B', 'C', 'D', 'E', 'F', "To'g'ri javob", 'Izoh'];

const SAMPLES: Array<{ match: RegExp; rows: string[][] }> = [
  { match: /matem|algebra|geometr|math/i, rows: [
    ['12 + 15 = ?', '27', '25', '37', '17', '', '', 'A', ''],
    ['x + 5 = 9 bo‘lsa, x nechaga teng?', '3', '5', '4', '14', '6', '', 'C', '9 − 5 = 4'],
  ] },
  { match: /ingliz|english|ielts|cefr/i, rows: [
    ['She ___ to school every day.', 'go', 'goes', 'going', 'gone', '', '', 'B', 'Present Simple, 3rd person'],
    ['Choose the opposite of "big".', 'tall', 'long', 'small', 'wide', 'heavy', '', 'C', ''],
  ] },
  { match: /rus|рус/i, rows: [
    ['Выберите правильный вариант: Я ___ в школу.', 'иду', 'идёт', 'идут', 'идти', '', '', 'A', ''],
    ['Антоним слова «большой»:', 'высокий', 'длинный', 'маленький', 'широкий', 'тяжёлый', '', 'C', ''],
  ] },
];
const GENERIC: string[][] = [
  ['O‘zbekiston poytaxti qaysi shahar?', 'Samarqand', 'Toshkent', 'Buxoro', 'Xiva', '', '', 'B', ''],
  ['Bir yilda necha oy bor?', '10', '11', '12', '13', '14', '', 'C', ''],
];

/** Fanga mos 2 ta namuna qator (savol, A–F, to'g'ri javob harfi, izoh): biri 4, biri 5 variantli. */
export function subjectSample(subject?: string): string[][] {
  const found = subject ? SAMPLES.find((s) => s.match.test(subject)) : undefined;
  return (found?.rows ?? GENERIC).map((r) => [...r]);
}

/** "Namuna" fayli: sarlavha, 2 ta namuna qator va qisqa yo'riqnoma (ikkinchi varaqda). */
export async function buildQuestionTemplate(subject?: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet('Savollar');
  sheet.addRow(TEMPLATE_HEADERS);
  for (const row of subjectSample(subject)) sheet.addRow(row);
  sheet.getRow(1).font = { bold: true };
  sheet.columns = [{ width: 48 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 14 }, { width: 30 }];
  const help = wb.addWorksheet("Yo'riqnoma");
  for (const line of [
    "Har qatorga bitta savol yozing. A–F ustunlariga variantlar: kamida 2 ta, ko'pi bilan 6 ta. Keraksiz ustunni bo'sh qoldiring.",
    "«To'g'ri javob» ustuniga to'g'ri variant harfini yozing: A, B, C, D, E yoki F.",
    "«Izoh» ixtiyoriy: HR testlarida javobdan keyin ko'rinadi; mavzu testlarida saqlanmaydi.",
    "Namuna qatorlarni o'chirib, o'z savollaringizni yozing. Bir faylda 50 tagacha savol.",
  ]) help.addRow([line]);
  help.getColumn(1).width = 90;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
