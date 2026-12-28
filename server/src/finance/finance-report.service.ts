import type { GroupOwner } from '../groups/group-owner.js';
import type { FilialScope } from '../filials/filial-scope.js';
import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import ExcelJS from 'exceljs';
import { FinanceService } from './finance.service.js';
import { expenseMethodLabel } from './expense-export-logic.js';

const MONEY = '#,##0';
const HEAD_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
const TOTAL_FILL: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };

/** Davr bo'yicha moliyaviy hisobot (.xlsx): Xulosa, Tushumlar, Xarajatlar, Qarzdorlar. */
@Injectable()
export class FinanceReportService {
  constructor(
    private readonly finance: FinanceService,
    private readonly dataSource: DataSource,
  ) {}

  async build(from: string | undefined, to: string | undefined, userId: number, scope: FilialScope, owner?: GroupOwner) {
    const data = await this.finance.reportData(from, to, scope, owner);
    const [user] = (await this.dataSource.query(`SELECT full_name AS name FROM users WHERE id = $1`, [userId])) as { name: string }[];

    const wb = new ExcelJS.Workbook();
    wb.creator = 'Today Ta’lim';
    wb.created = new Date();

    const incomeTotal = data.payments.reduce((sum, row) => sum + row.amount, 0);
    const expenseTotal = data.expenses.reduce((sum, row) => sum + row.amount, 0);

    // ---- Xulosa ----
    const sum = wb.addWorksheet('Xulosa', { views: [{ showGridLines: false }] });
    sum.columns = [{ width: 30 }, { width: 20 }, { width: 20 }, { width: 22 }, { width: 20 }];
    sum.mergeCells('A1:E1');
    sum.getCell('A1').value = 'Today Ta’lim — moliyaviy hisobot';
    sum.getCell('A1').font = { bold: true, size: 16 };
    sum.getCell('A2').value = `Davr: ${data.range.from} — ${data.range.to}`;
    sum.getCell('A3').value = `Tayyorlandi: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · ${user?.name ?? '—'}`;
    sum.getCell('A3').font = { color: { argb: 'FF64748B' } };
    if (data.truncated) {
      sum.getCell('A4').value = 'Diqqat: yozuvlar 20 000 tadan oşdi, röyxatlar qisqartirildi. Davrni kiçraytiring.';
      sum.getCell('A4').font = { bold: true, color: { argb: 'FFB91C1C' } };
    }

    const kpiHead = sum.getRow(6);
    kpiHead.values = ['Körsatkiç', 'Qiymat'];
    this.styleHead(kpiHead, 2);
    const kpis: [string, number | { formula: string; result: number }, string?][] = [
      ['Tuşum (davr)', incomeTotal],
      ['Xarajat (davr)', expenseTotal],
      ['Balans (tuşum − xarajat)', { formula: 'B7-B8', result: incomeTotal - expenseTotal }],
      ['Tölovlar soni', data.payments.length, '#,##0'],
      ['Joriy jami qarz', data.debts.totals.debt],
      ['Qarzdor öquvçilar soni', data.debts.totals.students, '#,##0'],
    ];
    kpis.forEach(([label, value, format], index) => {
      const row = sum.getRow(7 + index);
      row.getCell(1).value = label;
      row.getCell(2).value = value;
      row.getCell(2).numFmt = format ?? MONEY;
      row.getCell(2).font = { bold: true };
    });

    const monthsStart = 7 + kpis.length + 2;
    sum.getCell(`A${monthsStart - 1}`).value = 'Oxirgi 12 oy';
    sum.getCell(`A${monthsStart - 1}`).font = { bold: true, size: 12 };
    const monthHead = sum.getRow(monthsStart);
    monthHead.values = ['Oy', 'Tuşum', 'Xarajat', 'Kitob buyurtmalari', 'Qoldiq'];
    this.styleHead(monthHead, 5);
    [...data.summary.months].reverse().forEach((month, index) => {
      const r = monthsStart + 1 + index;
      const row = sum.getRow(r);
      row.values = [month.month, month.income, month.expenses, month.bookSpend, { formula: `B${r}-C${r}-D${r}`, result: month.balance }];
      for (let c = 2; c <= 5; c += 1) row.getCell(c).numFmt = MONEY;
    });

    // ---- Tushumlar ----
    const pay = wb.addWorksheet('Tuşumlar', { views: [{ state: 'frozen', ySplit: 1 }] });
    pay.columns = [
      { header: 'Sana', key: 'paidAt', width: 13 },
      { header: 'Öquvçi', key: 'studentName', width: 28 },
      { header: 'Guruh', key: 'groupName', width: 26 },
      { header: 'Usul', key: 'method', width: 12 },
      { header: 'Summa', key: 'amount', width: 16, style: { numFmt: MONEY } },
      { header: 'Izoh', key: 'note', width: 32 },
      { header: 'Qabul qildi', key: 'createdByName', width: 22 },
    ];
    this.styleHead(pay.getRow(1), 7);
    const methodLabels = new Map<string, string>((await this.finance.listPaymentMethods()).map((item: { key: string; label: string }) => [item.key, item.label]));
    for (const row of data.payments) {
      pay.addRow({ ...row, paidAt: row.paidAt.slice(0, 10), groupName: row.groupName ?? '', method: methodLabels.get(row.method) ?? row.method, createdByName: row.createdByName ?? '' });
    }
    this.addTotal(pay, data.payments.length, 5, 'Jami', incomeTotal, 4);
    pay.autoFilter = { from: 'A1', to: `G${Math.max(1, data.payments.length + 1)}` };

    // ---- Xarajatlar ----
    const exp = wb.addWorksheet('Xarajatlar', { views: [{ state: 'frozen', ySplit: 1 }] });
    exp.columns = [
      { header: 'Sana', key: 'spentAt', width: 13 },
      { header: 'Turi', key: 'category', width: 24 },
      { header: 'Izoh', key: 'note', width: 40 },
      { header: 'Summa', key: 'amount', width: 16, style: { numFmt: MONEY } },
      { header: 'Kiritdi', key: 'createdByName', width: 22 },
    ];
    this.styleHead(exp.getRow(1), 5);
    for (const row of data.expenses) exp.addRow({ ...row, spentAt: row.spentAt.slice(0, 10), createdByName: row.createdByName ?? '' });
    this.addTotal(exp, data.expenses.length, 4, 'Jami', expenseTotal, 3);
    exp.autoFilter = { from: 'A1', to: `E${Math.max(1, data.expenses.length + 1)}` };

    // ---- Qarzdorlar ----
    const debt = wb.addWorksheet('Qarzdorlar', { views: [{ state: 'frozen', ySplit: 1 }] });
    debt.columns = [
      { header: 'Öquvçi', key: 'fullName', width: 28 },
      { header: 'Telefon', key: 'phone', width: 18 },
      { header: 'Ota-ona telefoni', key: 'parentPhone', width: 18 },
      { header: 'Guruh', key: 'groups', width: 30 },
      { header: 'Kutilgan', key: 'expected', width: 15, style: { numFmt: MONEY } },
      { header: 'Tölangan', key: 'paid', width: 15, style: { numFmt: MONEY } },
      { header: 'Qarz', key: 'debt', width: 15, style: { numFmt: MONEY } },
      { header: 'Neça oy', key: 'monthsBehind', width: 11 },
      { header: 'Oxirgi tölov', key: 'lastPaymentAt', width: 14 },
    ];
    this.styleHead(debt.getRow(1), 9);
    for (const row of data.debts.items) debt.addRow({ ...row, lastPaymentAt: row.lastPaymentAt?.slice(0, 10) ?? '' });
    this.addTotal(debt, data.debts.items.length, 7, 'Jami qarz', data.debts.totals.debt, 6);
    debt.autoFilter = { from: 'A1', to: `I${Math.max(1, data.debts.items.length + 1)}` };

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return { buffer, filename: `moliya-hisobot-${data.range.from}_${data.range.to}.xlsx` };
  }

  /** Xarajatlar (.xlsx): ro'yxat va turlar bo'yicha xulosa. */
  async buildExpenses(from: string | undefined, to: string | undefined, category: string | undefined, scope: FilialScope) {
    const data = await this.finance.expenseExport(from, to, category, scope);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Today Ta’lim';
    wb.created = new Date();
    const many = data.filialCount > 1;

    const list = wb.addWorksheet('Xarajatlar', { views: [{ state: 'frozen', ySplit: 1 }] });
    list.columns = [
      { header: 'Sana', key: 'spentAt', width: 13 },
      ...(many ? [{ header: 'Filial', key: 'filialName', width: 16 }] : []),
      { header: 'Turi', key: 'category', width: 24 },
      { header: 'Nimaga (izoh)', key: 'note', width: 42 },
      { header: 'Qaysi puldan', key: 'method', width: 13 },
      { header: 'Summa', key: 'amount', width: 16, style: { numFmt: MONEY } },
      { header: 'Kiritdi', key: 'createdByName', width: 22 },
    ];
    const cols = many ? 7 : 6;
    const sumCol = many ? 6 : 5;
    this.styleHead(list.getRow(1), cols);
    for (const row of data.rows) {
      list.addRow({ ...row, spentAt: row.spentAt.slice(0, 10).split('-').reverse().join('.'), filialName: row.filialName ?? '', note: row.note ?? '',
        method: expenseMethodLabel(row.method), createdByName: row.createdByName ?? '' });
    }
    this.addTotal(list, data.rows.length, sumCol, 'Jami', data.total, sumCol - 1);
    if (data.rows.length) list.autoFilter = { from: 'A1', to: `${list.getColumn(cols).letter}${data.rows.length + 1}` };

    const byType = wb.addWorksheet('Turlar böyiça', { views: [{ state: 'frozen', ySplit: 1 }] });
    byType.columns = [
      { header: 'Turi', key: 'category', width: 28 },
      { header: 'Neçta', key: 'count', width: 10 },
      { header: 'Summa', key: 'amount', width: 18, style: { numFmt: MONEY } },
      { header: 'Ulushi, %', key: 'percent', width: 12 },
    ];
    this.styleHead(byType.getRow(1), 4);
    for (const g of data.groups) byType.addRow(g);
    this.addTotal(byType, data.groups.length, 3, 'Jami', data.total, 1);

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    return { buffer, filename: `xarajatlar-${data.from}_${data.to}.xlsx` };
  }

  private styleHead(row: ExcelJS.Row, cols: number) {
    for (let c = 1; c <= cols; c += 1) {
      const cell = row.getCell(c);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = HEAD_FILL;
      cell.alignment = { vertical: 'middle' };
    }
    row.height = 22;
  }

  /** Jadval ostiga "Jami" qatori (SUM formulasi, natijasi bilan). */
  private addTotal(ws: ExcelJS.Worksheet, count: number, sumCol: number, label: string, total: number, labelCol: number) {
    if (count === 0) return;
    const letter = ws.getColumn(sumCol).letter;
    const row = ws.getRow(count + 2);
    row.getCell(labelCol).value = label;
    row.getCell(sumCol).value = { formula: `SUM(${letter}2:${letter}${count + 1})`, result: total };
    row.getCell(sumCol).numFmt = MONEY;
    row.font = { bold: true };
    row.eachCell({ includeEmpty: true }, (cell) => { cell.fill = TOTAL_FILL; });
  }
}
