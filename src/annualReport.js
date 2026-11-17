// Laporan tahunan: kira bilangan anak yatim ditaja setiap bulan daripada ledger.
export const REPORT_MONTHS = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];
export const REPORT_MONTH_SHORT = ['JAN', 'FEB', 'MAC', 'APR', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEP', 'OKT', 'NOV', 'DIS'];

// Ledger dalam data.js guna kunci bercampur: 'JAN (2025)', 'FEB', 'Feb-26', 'Mac-27'.
const MONTH_TOKENS = { JAN: 1, JANUARI: 1, FEB: 2, FEBRUARI: 2, MAC: 3, MAR: 3, APR: 4, APRIL: 4, MEI: 5, MAY: 5, JUN: 6, JULAI: 7, JUL: 7, OGOS: 8, AUG: 8, SEP: 9, SEPT: 9, SEPTEMBER: 9, OKT: 10, OCT: 10, OKTOBER: 10, NOV: 11, NOVEMBER: 11, DIS: 12, DEC: 12, DISEMBER: 12 };

// 'JAN (2025)' | 'Feb-26' | 'FEB' -> { month, year|null }
export function parseLedgerKey(key) {
  const text = String(key).toUpperCase();
  const token = text.match(/[A-Z]+/);
  const month = token ? MONTH_TOKENS[token[0]] : undefined;
  if (!month) return null;
  const fullYear = text.match(/(20\d{2})/);
  const shortYear = text.match(/[-/](\d{2})(?!\d)/);
  const year = fullYear ? Number(fullYear[1]) : shortYear ? 2000 + Number(shortYear[1]) : null;
  return { month, year };
}

/**
 * Kira laporan tahunan daripada ledger setiap anak yatim.
 * Setiap bulan dikira: bilangan anak yatim dengan bayaran > 0, jumlah kutipan dan
 * bilangan anak yatim unik bagi tahun tersebut.
 * @returns {{rows: Array<{year:number, counts:number[], seen:boolean[], total:number, average:number, orphanCount:number}>, cumulativeMonths:number, cumulativeAmount:number}}
 */
export function buildAnnualReport(orphans = []) {
  const labelled = orphans
    .flatMap(orphan => Object.keys(orphan.ledger || {}).map(parseLedgerKey))
    .filter(parsed => parsed && parsed.year)
    .map(parsed => parsed.year);
  const baseYear = labelled.length ? Math.min(...labelled) : new Date().getFullYear();

  const counts = {}; const seen = {}; const sponsored = {};
  const bucket = year => {
    if (!counts[year]) { counts[year] = Array(12).fill(0); seen[year] = Array(12).fill(false); sponsored[year] = new Set(); }
    return counts[year];
  };
  let cumulativeMonths = 0; let cumulativeAmount = 0;

  orphans.forEach(orphan => {
    let currentYear = baseYear; let lastMonth = 1;
    Object.entries(orphan.ledger || {}).forEach(([key, value]) => {
      const parsed = parseLedgerKey(key);
      if (!parsed) return;
      const { month } = parsed;
      // Bulan tanpa tahun (cth. 'FEB') ikut tahun label terakhir; bulan menurun = tahun baharu.
      if (parsed.year) currentYear = parsed.year;
      else if (month < lastMonth) currentYear += 1;
      lastMonth = month;
      const amount = Number(value) || 0;
      // Ledger cells may be prepaid balances; money is counted from `received` when the loader provides it.
      const money = orphan.received ? Number(orphan.received[key] || 0) : amount;
      const row = bucket(currentYear);
      seen[currentYear][month - 1] = true;
      cumulativeAmount += money;
      if (amount > 0) { row[month - 1] += 1; sponsored[currentYear].add(orphan.id); cumulativeMonths += 1; }
    });
  });

  const rows = Object.keys(counts).map(Number).sort((a, b) => a - b).map(year => {
    const monthly = counts[year];
    const monthsWithData = monthly.filter((_, index) => seen[year][index]);
    const total = monthly.reduce((sum, count) => sum + count, 0);
    return { year, counts: monthly, seen: seen[year], total, average: monthsWithData.length ? Math.round(total / monthsWithData.length) : 0, orphanCount: sponsored[year].size };
  });
  return { rows, cumulativeMonths, cumulativeAmount };
}
