import { jsPDF } from 'jspdf';
import logoUrl from './assets/receipt/logo.png?url';
import stampUrl from './assets/receipt/stamp.png?url';
import signatureUrl from './assets/receipt/signature.png?url';

/**
 * Penjana resit PDF Syria Care.
 *
 * Fungsi utama:
 *   receiptNumber(payment, payments)                  -> "RSP-YYYYMM-XXX"
 *   amountInWords(amount)                             -> jumlah dalam perkataan (BM)
 *   generateReceiptPDF(payment, orphan, sponsor, opt)  -> Promise<jsPDF>
 *   downloadReceipt(payment, orphan, sponsor, opt)     -> Promise<nama fail>
 *   sendReceiptEmail(payment, orphan, sponsor, opt)    -> Promise<hasil simulasi>
 *
 * Nota: modul ini sengaja tidak mengimport data.js / payments.js supaya ia
 * boleh diuji dan diguna semula tanpa memuatkan keseluruhan masterlist.
 */

/* ------------------------------------------------------------------ *
 * Official Syria Care Malaysia receipt (layout follows the organisation's
 * Word template: header, three ruled fields, RM / bank box, stamp, signature).
 * ------------------------------------------------------------------ */
export const ORG = {
  name: 'SYRIA CARE MALAYSIA',
  address: ['NO. 43A, JALAN BOLA JARING 13/15,', 'SEKSYEN 13, 40100 SHAH ALAM,', 'SELANGOR DARUL EHSAN'],
  phone: 'TEL: 03-5523 4077 | 011-2880 9820',
  registration: 'No. Pendaftaran: PPM-035-10-11022014',
};
const INK = [17, 17, 17];
const RED = [230, 0, 18];
const MUTED = [110, 110, 110];
const FONT = 'helvetica';
const MONTHS_UPPER = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];

/* ------------------------------------------------------------------ *
 * Pemformatan
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 * Nombor resit: RSP-YYYYMM-XXX
 * YYYYMM diambil daripada tarikh pembayaran diterima (fallback: bulan ansuran).
 * XXX ialah urutan bayaran dalam bulan yang sama (001, 002, ...).
 * ------------------------------------------------------------------ */
const issueMonth = payment =>
  /^\d{4}-\d{2}/.test(payment?.paidAt || '') ? payment.paidAt.slice(0, 7) : (payment?.month || '').slice(0, 7);

export function receiptNumber(payment, payments = []) {
  if (!payment) return 'RSP-000000-000';
  if (payment.receiptNo) return payment.receiptNo;

  const month = issueMonth(payment);
  if (!/^\d{4}-\d{2}$/.test(month)) return 'RSP-000000-001';

  const sameMonth = (Array.isArray(payments) ? payments : [])
    .filter(item => item && issueMonth(item) === month)
    .sort(
      (a, b) =>
        String(a.paidAt || '').localeCompare(String(b.paidAt || '')) ||
        String(a.createdAt || '').localeCompare(String(b.createdAt || '')) ||
        String(a.id || '').localeCompare(String(b.id || '')),
    );

  const index = sameMonth.findIndex(item => item.id === payment.id);
  // Jika resit dijana sejurus selepas rekod disimpan, bayaran itu belum ada
  // dalam senarai — maka ia mengambil nombor urutan seterusnya.
  const sequence = index >= 0 ? index + 1 : sameMonth.length + 1;

  return `RSP-${month.replace('-', '')}-${String(sequence).padStart(3, '0')}`;
}

/* ------------------------------------------------------------------ *
 * Jumlah dalam perkataan (Bahasa Melayu)
 * ------------------------------------------------------------------ */
const ONES = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'lapan', 'sembilan'];

function below100(n) {
  if (n < 10) return ONES[n];
  if (n === 10) return 'sepuluh';
  if (n === 11) return 'sebelas';
  if (n < 20) return `${ONES[n - 10]} belas`;
  const tens = Math.floor(n / 10);
  const rest = n % 10;
  return `${ONES[tens]} puluh${rest ? ` ${ONES[rest]}` : ''}`;
}

function below1000(n) {
  if (n < 100) return below100(n);
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const head = hundreds === 1 ? 'seratus' : `${ONES[hundreds]} ratus`;
  return rest ? `${head} ${below100(rest)}` : head;
}

export function amountInWords(amount) {
  const cents = Math.round(Number(amount || 0) * 100);
  if (!Number.isFinite(cents) || cents <= 0) return 'Ringgit Malaysia Kosong Sahaja';
  const ringgit = Math.floor(cents / 100);
  const sen = cents % 100;

  let words = 'kosong';
  if (ringgit > 0) {
    const parts = [];
    const juta = Math.floor(ringgit / 1000000);
    const ribu = Math.floor((ringgit % 1000000) / 1000);
    const rest = ringgit % 1000;
    if (juta) parts.push(`${below1000(juta)} juta`);
    if (ribu === 1) parts.push('seribu');
    else if (ribu) parts.push(`${below1000(ribu)} ribu`);
    if (rest) parts.push(below1000(rest));
    words = parts.join(' ');
  }

  const capitalise = text => text.charAt(0).toUpperCase() + text.slice(1);
  return sen
    ? `Ringgit Malaysia ${capitalise(words)} dan ${below100(sen)} sen`
    : `Ringgit Malaysia ${capitalise(words)} Sahaja`;
}

/* ------------------------------------------------------------------ *
 * Images (loaded once; skipped with a timeout so a missing image never blocks the receipt)
 * ------------------------------------------------------------------ */
const imageCache = new Map();

function loadImage(url, type = 'image/png') {
  if (imageCache.has(url)) return imageCache.get(url);
  const promise = new Promise(resolve => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') { resolve(null); return; }
    const image = new Image();
    const timer = setTimeout(() => resolve(null), 2500);
    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        resolve({ dataUrl: canvas.toDataURL(type), ratio: image.naturalWidth / image.naturalHeight || 1, format: type === 'image/jpeg' ? 'JPEG' : 'PNG' });
      } catch { resolve(null); }
    };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = url;
  }).then(result => { if (!result) imageCache.delete(url); return result; });
  imageCache.set(url, promise);
  return promise;
}

function fitText(doc, text, maxWidth) {
  const value = String(text ?? '').trim();
  if (!value) return '';
  if (doc.getTextWidth(value) <= maxWidth) return value;
  let out = value;
  while (out.length > 3 && doc.getTextWidth(`${out}...`) > maxWidth) out = out.slice(0, -1);
  return `${out.trim()}...`;
}

const upperDate = iso => {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return y && m && d ? `${d} ${MONTHS_UPPER[m - 1]} ${y}` : '';
};
const upperMonth = ym => {
  const [y, m] = String(ym).slice(0, 7).split('-').map(Number);
  return y && m ? `${MONTHS_UPPER[m - 1]} ${y}` : '';
};
const addMonth = (ym, n) => { const [y, m] = String(ym).split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const countWord = n => (n >= 1 && n < 1000 ? below1000(n).toUpperCase() : String(n));

/**
 * What one receipt covers. A sponsor paying for several children in the same month gets one receipt
 * ("SUMBANGAN TAJAAN DUA ANAK YATIM SYRIA ..."); a lump sum covers the months it prepaid.
 */
export function receiptContent(payment, orphan, options = {}) {
  const same = (options.combine === false ? [] : options.payments || [])
    .filter(p => p && p.sponsorId === payment.sponsorId && p.month === payment.month && Number(p.amount) > 0
      && (p.dateKnown === false || payment.dateKnown === false || String(p.paidAt).slice(0, 10) === String(payment.paidAt).slice(0, 10)));
  const items = same.some(p => p.id === payment.id) ? same : [payment, ...same];
  const unique = [...new Map(items.map(p => [p.id, p])).values()];
  const rateOf = p => Number((p.orphanId === orphan?.id ? orphan : (options.orphans || []).find(o => o.id === p.orphanId))?.monthlyAmount) || 0;
  const covered = unique.map(p => { const rate = rateOf(p); return rate > 0 && Number(p.amount) > rate ? Math.round(Number(p.amount) / rate) : 1; });
  const months = covered.every(c => c === covered[0]) ? covered[0] : 1;
  const period = months > 1 ? `${upperMonth(payment.month)} - ${upperMonth(addMonth(payment.month, months - 1))}` : upperMonth(payment.month);
  const names = unique.map(p => (p.orphanId === orphan?.id ? orphan.name : p.orphanName) || p.orphanId).filter(Boolean);
  // A combined receipt keeps one number whichever child's row opened it.
  const leader = unique.map(p => ({ p, no: receiptNumber(p, options.payments || []) })).sort((x, y) => x.no.localeCompare(y.no))[0]?.p || payment;
  return {
    leader,
    total: unique.reduce((sum, p) => sum + Number(p.amount || 0), 0),
    children: unique.length,
    names,
    purpose: `SUMBANGAN TAJAAN ${countWord(unique.length)} ANAK YATIM SYRIA ${period}`,
    months,
  };
}

/* ------------------------------------------------------------------ *
 * Resit
 * ------------------------------------------------------------------ */
export async function generateReceiptPDF(payment, orphan, sponsor, options = {}) {
  if (!payment) throw new Error('Rekod bayaran diperlukan untuk menjana resit.');
  if (!orphan) throw new Error('Maklumat anak tajaan diperlukan untuk menjana resit.');

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const payer = sponsor || { name: payment.sponsorName };
  const content = receiptContent(payment, orphan, options);
  const no = options.receiptNo || receiptNumber(content.leader, options.payments || []);
  // Masterlist imports carry no real receipt date: the receipt is dated the day it is issued.
  const imported = payment.dateKnown === false;
  const date = imported || !/^\d{4}-\d{2}-\d{2}/.test(payment.paidAt || '') ? new Date().toISOString().slice(0, 10) : payment.paidAt;
  const words = amountInWords(content.total).replace(/^Ringgit Malaysia\s+/i, '').toUpperCase();
  const withImages = options.logo !== null && options.images !== false;
  const [logo, stampImg, signature] = withImages
    ? await Promise.all([loadImage(logoUrl), loadImage(stampUrl), loadImage(signatureUrl)])
    : [null, null, null];

  doc.setProperties({
    title: `Resit ${no} - ${payer.name || ''}`.trim(),
    subject: content.purpose,
    author: 'Syria Care Malaysia',
    creator: 'Sistem Pengurusan Tajaan Syria Care',
    keywords: [no, orphan.id, String(payer.id ?? '')].join(', '),
  });
  doc.setTextColor(...INK);

  /* --- Header --- */
  if (logo) doc.addImage(logo.dataUrl, logo.format, 15.7, 16.5, 52, 52 / logo.ratio);
  else { doc.setFont(FONT, 'bold'); doc.setFontSize(18); doc.text('Syria Care', 16, 28); }
  doc.setFont(FONT, 'bolditalic');
  doc.setFontSize(7.4);
  doc.text(ORG.registration, 15.5, 36.2);

  doc.setFont(FONT, 'bold');
  doc.setFontSize(14.5);
  doc.text(ORG.name, 75.4, 21);
  doc.setFont(FONT, 'normal');
  doc.setFontSize(8.6);
  [...ORG.address, ORG.phone].forEach((line, i) => doc.text(line, 75.4, 26.2 + i * 4.55));

  doc.setFont(FONT, 'bolditalic');
  doc.setFontSize(8.8);
  doc.text('RESIT RASMI', 150.6, 26.2);
  doc.setFont(FONT, 'italic');
  doc.setFontSize(8);
  doc.text('No:', 150.6, 33.2);
  doc.setFont(FONT, 'bold');
  doc.setTextColor(...RED);
  doc.setFontSize(no.length > 9 ? 13 : 18);
  doc.text(no, 157.2, 33.6);
  doc.setTextColor(...INK);
  doc.setFont(FONT, 'bolditalic');
  doc.setFontSize(8.8);
  doc.text('Tarikh:', 150.6, 39.2);
  doc.setFont(FONT, 'bold');
  doc.text(upperDate(date), 163, 39.2);

  /* --- Ruled fields --- */
  const fields = [
    ['Diterima daripada', String(payer.name || '').toUpperCase()],
    ['Ringgit Malaysia', words],
    ['Untuk bayaran', content.purpose],
  ];
  fields.forEach(([label, value], i) => {
    const y = 49 + i * 9.6;
    doc.setFont(FONT, 'bolditalic');
    doc.setFontSize(9);
    doc.text(label, 12.7, y);
    doc.setFont(FONT, 'normal');
    doc.text(':', 48, y);
    let size = 9;
    doc.setFontSize(size);
    while (doc.getTextWidth(value) > 142 && size > 7) { size -= 0.25; doc.setFontSize(size); }
    doc.text(fitText(doc, value, 142), 52.3, y);
    doc.setDrawColor(...INK);
    doc.setLineWidth(0.25);
    doc.line(50.8, y + 1.4, 195, y + 1.4);
  });
  if (content.names.length) {
    doc.setFont(FONT, 'italic');
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    doc.text(fitText(doc, `Anak tajaan: ${content.names.join(', ')}`, 142), 52.3, 49 + 2 * 9.6 + 5.2);
    doc.setTextColor(...INK);
  }

  /* --- RM and bank boxes --- */
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.3);
  doc.rect(10.4, 79.2, 41.2, 4.8);
  doc.setFont(FONT, 'bold');
  doc.setFontSize(9);
  doc.text('RM', 12.4, 82.7);
  doc.text(Number(content.total).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 49.6, 82.7, { align: 'right' });

  doc.rect(10.4, 88.6, 41.2, 15);
  doc.line(10.4, 93.6, 51.6, 93.6);
  doc.line(10.4, 98.6, 51.6, 98.6);
  doc.setFontSize(8.2);
  doc.text('BANK', 12.4, 92.2);
  doc.text('CEK NO', 12.4, 97.2);
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.6);
  doc.text(fitText(doc, payment.method || '', 28), 26, 92.2);
  doc.text(fitText(doc, payment.reference || '', 28), 26, 97.2);

  /* --- Stamp and signature --- */
  if (stampImg) doc.addImage(stampImg.dataUrl, stampImg.format, 77, 78.2, 27, 27);
  if (signature) doc.addImage(signature.dataUrl, signature.format, 136, 85, 42, 42 / signature.ratio);
  doc.setLineDashPattern([0.4, 0.6], 0);
  doc.setLineWidth(0.25);
  doc.line(54, 106.7, 119.4, 106.7);
  doc.line(126.2, 106.7, 191, 106.7);
  doc.setLineDashPattern([], 0);
  doc.setFont(FONT, 'normal');
  doc.setFontSize(8.6);
  doc.text('Cop Syria Care', 86.7, 111, { align: 'center' });
  doc.text('Eksekutif Syria Care', 158.6, 111, { align: 'center' });

  /* --- System note (small, under the receipt) --- */
  doc.setFontSize(6.4);
  doc.setTextColor(...MUTED);
  doc.text(`Resit dijana oleh Sistem Pengurusan Tajaan Syria Care · Kod semakan ${verificationCode(payment, no)}${imported ? ' · Tarikh terima asal tidak direkod (data masterlist)' : ''}`, 12.7, 119);
  doc.setTextColor(...INK);

  return doc;
}

/* Kod semakan ringkas (bukan kriptografi) untuk pengenalan dokumen. */
export function verificationCode(payment, receiptNo = receiptNumber(payment)) {
  const seed = `${receiptNo}|${payment?.id || ''}|${payment?.amount || 0}|${payment?.paidAt || ''}`;
  let hash = 5381;
  for (let index = 0; index < seed.length; index++) hash = ((hash << 5) + hash + seed.charCodeAt(index)) >>> 0;
  return hash.toString(16).toUpperCase().padStart(8, '0').slice(0, 8);
}

export function receiptFilename(payment, orphan) {
  const no = payment?.receiptNo || receiptNumber(payment);
  return `Resit-${no}-${orphan?.id || payment?.orphanId || 'TAJAAN'}.pdf`;
}

/* ------------------------------------------------------------------ *
 * Muat turun
 * ------------------------------------------------------------------ */
/** Receipt as a blob URL, for viewing in a browser tab. */
export async function receiptBlobUrl(payment, orphan, sponsor, options = {}) {
  const doc = await generateReceiptPDF(payment, orphan, sponsor, options);
  return URL.createObjectURL(doc.output('blob'));
}

export async function downloadReceipt(payment, orphan, sponsor, options = {}) {
  const doc = await generateReceiptPDF(payment, orphan, sponsor, options);
  const filename = options.filename || receiptFilename(payment, orphan);
  doc.save(filename);
  return filename;
}

/** The receipt as a base64 PDF for an email attachment. */
export async function receiptAttachment(payment, orphan, sponsor, options = {}) {
  const doc = await generateReceiptPDF(payment, orphan, sponsor, options);
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { filename: receiptFilename(payment, orphan), base64: btoa(binary), receiptNo: receiptNumber(payment, options.payments) };
}

/* ------------------------------------------------------------------ *
 * Hantar emel — simulasi kerana tiada backend.
 * PDF tetap dijana & disimpan, kemudian toast dipaparkan.
 * ------------------------------------------------------------------ */
export async function sendReceiptEmail(payment, orphan, sponsor, options = {}) {
  const { payments = [], notify, delay = 550 } = options;
  const receiptNo = receiptNumber(payment, payments);
  const filename = await downloadReceipt(payment, orphan, sponsor, { ...options, payments });

  // Simulasi panggilan API / SMTP.
  await new Promise(resolve => setTimeout(resolve, delay));

  const message = 'Resit dijana dan disimpan';
  if (typeof notify === 'function') notify(message);

  return {
    ok: true,
    simulated: true,
    message,
    filename,
    receiptNo,
    to: sponsor?.email || '',
  };
}
