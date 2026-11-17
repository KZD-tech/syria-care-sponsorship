// ── Eksport data: CSV (vanilla JS) + Excel (SheetJS) ────────────────────────
// CSV  : tiada dependency, escape petikan/koma/baris baharu.
// Excel: perlu SheetJS  →  npm install xlsx
//
// Kedua-dua fungsi exportToCSV/exportToExcel memulangkan bilangan rekod yang
// dieksport (`Number`) supaya pemanggil boleh papar toast
// "Data dieksport: X rekod".

const pad = value => String(value).padStart(2, '0');

/** Tarikh hari ini sebagai YYYY-MM-DD (untuk nama fail). */
export function fileStamp(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Nama fail standard: syria-care-<slug>-<YYYY-MM-DD>.<ext> */
export function exportFilename(slug, extension, date) {
  return `syria-care-${slug}-${fileStamp(date)}.${extension}`;
}

/** Terima ['nama'] atau [{ key, label, value? }] → senarai kolum seragam. */
function normaliseColumns(headers) {
  if (!Array.isArray(headers) || !headers.length) return null;
  return headers.map(column =>
    typeof column === 'string'
      ? { key: column, label: column }
      : { key: column.key, label: column.label || column.key, value: column.value }
  );
}

/** Ambil nilai sel: guna kolum.value(row) jika ada, jika tidak row[key]. */
function cellValue(row, column) {
  const value = typeof column.value === 'function' ? column.value(row) : row?.[column.key];
  return value === null || value === undefined ? '' : value;
}

/** Escape satu sel CSV: balut dalam "..." jika ada koma, petikan atau baris baharu. */
export function escapeCsv(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Neutralise spreadsheet formulas (CSV injection): =, @, tab/CR, or +/- that is not a plain number/phone.
  if (/^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-]?[\d\s().-]+$/.test(text))) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Bina teks CSV (header + rows). Fungsi tulen — mudah diuji tanpa DOM. */
export function buildCsv(data = [], headers = null) {
  const rows = Array.isArray(data) ? data : [];
  const columns = normaliseColumns(headers) || Object.keys(rows[0] || {}).map(key => ({ key, label: key }));
  const lines = [];
  if (columns.length) lines.push(columns.map(column => escapeCsv(column.label)).join(','));
  rows.forEach(row => lines.push(columns.map(column => escapeCsv(cellValue(row, column))).join(',')));
  return lines.join('\r\n');
}

/** Mesej ralat eksport yang boleh difahami pengguna. */
export function exportErrorText(error) {
  const message = String(error?.message || error || '');
  if (/xlsx|resolve|dynamically imported|Failed to fetch/i.test(message)) {
    return 'Modul Excel belum dipasang. Jalankan: npm install xlsx';
  }
  return message || 'Eksport gagal. Sila cuba lagi.';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Eksport CSV — vanilla JS, tiada dependency.
 * @returns {number} bilangan rekod yang dieksport
 */
export function exportToCSV(data = [], filename = exportFilename('data', 'csv'), headers = null) {
  const rows = Array.isArray(data) ? data : [];
  // BOM UTF-8 supaya Excel Windows membaca aksen/Arab dengan betul.
  const blob = new Blob(['\uFEFF', buildCsv(rows, headers)], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
  return rows.length;
}

let sheetJs = null;

/** Muatkan SheetJS sekali sahaja (lazy — tidak membebankan bundle awal). */
async function loadSheetJs() {
  if (sheetJs) return sheetJs;
  if (globalThis.XLSX?.utils) return (sheetJs = globalThis.XLSX);
  const module = await import('xlsx');
  sheetJs = module?.utils ? module : module?.default;
  if (!sheetJs?.utils) throw new Error('Modul xlsx tidak lengkap.');
  return sheetJs;
}

/** Nama sheet Excel: buang aksara terlarang dan hadkan 31 aksara. */
function safeSheetName(name) {
  return String(name || 'Data').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Data';
}

/**
 * Eksport Excel (.xlsx) — memerlukan SheetJS: `npm install xlsx`.
 * @returns {Promise<number>} bilangan rekod yang dieksport
 */
export async function exportToExcel(data = [], filename = exportFilename('data', 'xlsx'), sheetName = 'Data', headers = null) {
  const rows = Array.isArray(data) ? data : [];
  const XLSX = await loadSheetJs();
  const columns = normaliseColumns(headers) || Object.keys(rows[0] || {}).map(key => ({ key, label: key }));
  const header = columns.map(column => column.label);
  const body = rows.map(row => columns.map(column => cellValue(row, column)));
  const sheet = XLSX.utils.aoa_to_sheet([header, ...body]);

  // Lebar kolum ikut kandungan (maks 48 aksara).
  sheet['!cols'] = columns.map((column, index) => ({
    wch: Math.min(48, Math.max(column.label.length, ...body.map(row => String(row[index] ?? '').length)) + 2)
  }));
  if (body.length) {
    sheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: body.length, c: Math.max(0, columns.length - 1) } })
    };
  }

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, safeSheetName(sheetName));
  XLSX.writeFile(book, filename, { compression: true });
  return rows.length;
}

// ── Takrifan kolum eksport ───────────────────────────────────────────────────
// Halaman membina baris rata (flatten) dahulu, kemudian guna kolum ini.

export const ORPHAN_COLUMNS = [
  { key: 'id', label: 'ID' },
  { key: 'name', label: 'Nama' },
  { key: 'arabicName', label: 'Nama Arab' },
  { key: 'statusLabel', label: 'Status rekod' },
  { key: 'sponsorshipLabel', label: 'Status tajaan' },
  { key: 'ngo', label: 'NGO' },
  { key: 'scCode', label: 'Kod SC' },
  { key: 'gender', label: 'Jantina' },
  { key: 'age', label: 'Umur' },
  { key: 'yearOfBirth', label: 'Tahun lahir' },
  { key: 'fatherName', label: 'Nama bapa' },
  { key: 'motherName', label: 'Nama ibu' },
  { key: 'guardian', label: 'Penjaga' },
  { key: 'location', label: 'Lokasi' },
  { key: 'school', label: 'Sekolah' },
  { key: 'sponsorLabel', label: 'Penaja' },
  { key: 'sponsorTel', label: 'Telefon penaja' },
  { key: 'sponsorEmail', label: 'Emel penaja' },
  { key: 'sponsorAddress', label: 'Alamat penaja' },
  { key: 'typeOfPayment', label: 'Jenis bayaran' },
  { key: 'modeOfPayment', label: 'Mod bayaran' },
  { key: 'monthlyAmount', label: 'Bayaran bulanan (RM)' },
  { key: 'durationMonths', label: 'Tempoh (bulan)' },
  { key: 'startDate', label: 'Tarikh mula' },
  { key: 'endDate', label: 'Tarikh tamat' },
  { key: 'endOfContract', label: 'Bulan tamat kontrak' },
  { key: 'contractYear', label: 'Tahun kontrak' },
  { key: 'lastPaymentDate', label: 'Bayaran terakhir' },
  { key: 'toSend', label: 'Untuk dihantar' },
  { key: 'notes', label: 'Catatan' }
];

export const SPONSOR_COLUMNS = [
  { key: 'id', label: 'ID Penaja', value: row => `P-${String(row.id).padStart(3, '0')}` },
  { key: 'name', label: 'Nama penaja' },
  { key: 'type', label: 'Jenis' },
  { key: 'email', label: 'Emel' },
  { key: 'phone', label: 'Telefon' },
  { key: 'address', label: 'Alamat' },
  { key: 'monthly', label: 'Komitmen bulanan (RM)' },
  { key: 'childrenCount', label: 'Bilangan anak ditaja' },
  { key: 'childrenIds', label: 'ID anak ditaja' }
];

export const PAYMENT_COLUMNS = [
  { key: 'monthLabel', label: 'Bulan ansuran' },
  { key: 'sponsorName', label: 'Penaja' },
  { key: 'orphanName', label: 'Anak yatim' },
  { key: 'orphanId', label: 'ID anak' },
  { key: 'monthlyAmount', label: 'Ansuran bulanan (RM)' },
  { key: 'statusLabel', label: 'Status bayaran' },
  { key: 'paidAt', label: 'Tarikh bayar' },
  { key: 'paidAmount', label: 'Jumlah dibayar (RM)' },
  { key: 'reference', label: 'No. rujukan' },
  { key: 'method', label: 'Kaedah' }
];
