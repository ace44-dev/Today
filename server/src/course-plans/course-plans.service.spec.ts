import { readFileSync } from 'node:fs';
import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { CoursePlansService } from './course-plans.service.js';

const service = new CoursePlansService(null as never, null as never);

async function xlsx(rows: (string | number)[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Reja');
  rows.forEach((row) => sheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

describe('Excel dan mavzu o‘qish', () => {
  it('sarlavha, raqam va daraja ustunlari bilan', async () => {
    const buffer = await xlsx([['№', 'Mavzu', 'Daraja'], [1, 'Unit 1: Greetings', 1], [2, 'Unit 2: Family', 1], [3, 'Unit 3: Travel', 2]]);
    const units = await service['unitsFromXlsx'](buffer);
    expect(units).toEqual([
      { title: 'Unit 1: Greetings', level: 1 }, { title: 'Unit 2: Family', level: 1 }, { title: 'Unit 3: Travel', level: 2 },
    ]);
  });
  it('sarlavhasiz oddiy ro‘yxat', async () => {
    const units = await service['unitsFromXlsx'](await xlsx([[1, 'Kvadrat tenglamalar'], [2, 'Viyet teoremasi']]));
    expect(units.map((u) => u.title)).toEqual(['Kvadrat tenglamalar', 'Viyet teoremasi']);
  });
  it('buzilgan fayl tushunarli xato beradi', async () => {
    await expect(service['unitsFromXlsx'](Buffer.from('PK-buzilgan'))).rejects.toThrow('Excel');
  });
  it('namuna fayl (client/public/namuna-kurs-rejasi.xlsx) to‘g‘ri o‘qiladi', async () => {
    const units = await service['unitsFromXlsx'](readFileSync(new URL('../../../client/public/namuna-kurs-rejasi.xlsx', import.meta.url)));
    expect(units).toHaveLength(12);
    expect(units[0]).toEqual({ title: 'Unit 1. Greetings and introductions', level: 1 });
    expect(units[11].level).toBe(4);
  });
});
