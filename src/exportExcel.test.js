import { afterEach, describe, expect, it, vi } from 'vitest';
import ExcelJS from 'exceljs';
import { exportToExcel } from './export';

const readBlob = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsArrayBuffer(blob); });

afterEach(() => vi.restoreAllMocks());

describe('exportToExcel', () => {
  it('writes a real workbook with plain-text cells (no formulas)', async () => {
    let captured;
    URL.createObjectURL = vi.fn(blob => { captured = blob; return 'blob:test'; });
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const count = await exportToExcel([{ name: '=1+1', amount: 300 }, { name: 'Ali', amount: 150 }], 'ujian.xlsx', 'Ujian', [{ key: 'name', label: 'Nama' }, { key: 'amount', label: 'Jumlah' }]);
    expect(count).toBe(2);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await readBlob(captured));
    const sheet = book.getWorksheet('Ujian');
    expect(sheet.getRow(1).values.slice(1)).toEqual(['Nama', 'Jumlah']);
    expect(sheet.getCell('A2').value).toBe('=1+1'); // text, not { formula }
    expect(sheet.getCell('B3').value).toBe(150);
  });
});
