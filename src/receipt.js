import { jsPDF } from 'jspdf';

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
 * Palet jenama Syria Care
 * ------------------------------------------------------------------ */
const TEAL = [13, 148, 136];
const TEAL_DARK = [15, 118, 110];
const TEAL_TINT = [240, 253, 250];
const INK = [15, 23, 42];
const SLATE = [71, 85, 105];
const MUTED = [148, 163, 184];
const BORDER = [226, 232, 240];
const GREEN = [5, 150, 105];

const PAGE_W = 210;
const PAGE_H = 297;
const M = 18; // margin kiri/kanan
const RIGHT = PAGE_W - M; // 192
const CONTENT_W = RIGHT - M; // 174

const FONT = 'helvetica';
const SERIF = 'times';

/* ------------------------------------------------------------------ *
 * Pemformatan
 * ------------------------------------------------------------------ */
const money = value =>
  `RM ${Number(value || 0).toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const shortDate = date =>
  /^\d{4}-\d{2}-\d{2}/.test(date || '')
    ? new Date(`${date.slice(0, 10)}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' })
    : '—';

// Selari dengan payments.monthLabel() untuk pastikan label bulan konsisten.
const monthName = month => {
  if (!/^\d{4}-\d{2}/.test(month || '')) return '—';
  const [year, index] = month.slice(0, 7).split('-').map(Number);
  return new Intl.DateTimeFormat('ms-MY', { month: 'long', year: 'numeric' }).format(new Date(year, index - 1, 1));
};

const stamp = (date = new Date()) =>
  date.toLocaleString('ms-MY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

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
 * Logo (dimuatkan sekali, dengan had masa supaya PDF tidak tergantung
 * apabila imej tiada — contohnya dalam ujian jsdom)
 * ------------------------------------------------------------------ */
let logoPromise = null;

function loadLogo() {
  if (logoPromise) return logoPromise;
  logoPromise = new Promise(resolve => {
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      logoPromise = null;
      resolve(null);
      return;
    }
    const image = new Image();
    const timer = setTimeout(() => {
      logoPromise = null; // benarkan cubaan semula pada resit berikutnya
      resolve(null);
    }, 1500);
    image.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        canvas.getContext('2d').drawImage(image, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          ratio: image.naturalWidth / image.naturalHeight || 3,
        });
      } catch {
        resolve(null);
      }
    };
    image.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    image.src = '/syria-care-logo.png';
  });
  return logoPromise;
}

/* ------------------------------------------------------------------ *
 * Pembantu lukisan
 * ------------------------------------------------------------------ */
function fitText(doc, text, maxWidth) {
  const value = String(text ?? '').trim();
  if (!value) return '—';
  if (doc.getTextWidth(value) <= maxWidth) return value;
  let out = value;
  while (out.length > 3 && doc.getTextWidth(`${out}...`) > maxWidth) out = out.slice(0, -1);
  return `${out.trim()}...`;
}

function sectionCard(doc, { x, y, w, h, title }) {
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(x, y, w, h, 2.5, 2.5, 'S');
  doc.setFillColor(...TEAL_TINT);
  doc.roundedRect(x, y, w, 8, 2.5, 2.5, 'F');
  doc.setFillColor(...TEAL);
  doc.rect(x, y + 6, w, 2, 'F');
  doc.setFont(FONT, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...TEAL_DARK);
  doc.text(title, x + 4, y + 5.4, { charSpace: 0.4 });
}

function field(doc, { label, value, x, y, labelW, maxWidth }) {
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text(label, x, y);
  doc.setFontSize(8.8);
  doc.setTextColor(...INK);
  doc.text(fitText(doc, value, maxWidth), x + labelW, y);
}

/* ------------------------------------------------------------------ *
 * Resit
 * ------------------------------------------------------------------ */
export async function generateReceiptPDF(payment, orphan, sponsor, options = {}) {
  if (!payment) throw new Error('Rekod bayaran diperlukan untuk menjana resit.');
  if (!orphan) throw new Error('Maklumat anak tajaan diperlukan untuk menjana resit.');

  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const no = options.receiptNo || receiptNumber(payment, options.payments || []);
  const payer = sponsor || { name: payment.sponsorName };
  const amount = Number(payment.amount || 0);
  const method = payment.method || 'Pindahan Bank';
  // Masterlist imports have no real receipt date or recorder; never print invented ones on an official receipt.
  const imported = payment.dateKnown === false;
  const actor = imported || !payment.actor || payment.actor === 'Import' ? 'Pentadbir Syria Care' : payment.actor;
  // A prepaid lump sum (e.g. RM1,800 at RM300/month) covers several months starting at its own month.
  const rate = Number(orphan?.monthlyAmount) || 0;
  const monthsCovered = rate > 0 && amount > rate ? Math.round(amount / rate) : 1;
  const lastMonth = (() => { const [y, m] = String(payment.month).split('-').map(Number); const d = new Date(y, m - 1 + monthsCovered - 1, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const today = new Date().toISOString().slice(0, 10);

  doc.setProperties({
    title: `Resit ${no} — ${orphan.name}`,
    subject: `Resit bayaran tajaan ${monthName(payment.month)}`,
    author: 'Syria Care',
    creator: 'Sistem Pengurusan Tajaan Syria Care',
    keywords: [no, orphan.id, String(payer.id ?? '')].join(', '),
  });

  /* --- Kepala: jalur jenama + logo + blok resit --- */
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, PAGE_W, 7, 'F');

  // Hantar `logo: null` untuk melangkau imej (contoh: penjanaan berkelompok);
  // hantar `logo: { dataUrl, ratio }` untuk guna semula logo yang sudah dimuatkan.
  const logo = 'logo' in options ? options.logo : await loadLogo();
  if (logo?.dataUrl) {
    const maxW = 44;
    const maxH = 19;
    const ratio = logo.ratio || 3;
    const width = Math.min(maxW, maxH * ratio);
    const height = width / ratio;
    doc.addImage(logo.dataUrl, 'PNG', M, 14 + (maxH - height) / 2, width, height);
  } else {
    doc.setFont(FONT, 'bold');
    doc.setFontSize(19);
    doc.setTextColor(...TEAL_DARK);
    doc.text('SYRIA CARE', M, 26);
    doc.setFont(FONT, 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...MUTED);
    doc.text('SISTEM PENGURUSAN TAJAAN', M, 31, { charSpace: 0.7 });
  }

  doc.setFont(FONT, 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...TEAL_DARK);
  doc.text('RESIT BAYARAN', RIGHT, 22, { align: 'right' });

  doc.setFont(FONT, 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(...INK);
  doc.text(`No. Resit: ${no}`, RIGHT, 31, { align: 'right' });

  doc.setFont(FONT, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...SLATE);
  doc.text(`Tarikh Resit: ${shortDate(imported ? today : payment.paidAt)}`, RIGHT, 37, { align: 'right' });
  doc.text(monthsCovered > 1 ? `Bulan Ansuran: ${monthName(payment.month)} – ${monthName(lastMonth)}` : `Bulan Ansuran: ${monthName(payment.month)}`, RIGHT, 42, { align: 'right' });

  doc.setDrawColor(...TEAL);
  doc.setLineWidth(0.5);
  doc.line(M, 50, RIGHT, 50);

  /* --- Jalur tajuk --- */
  doc.setFillColor(...TEAL_TINT);
  doc.roundedRect(M, 55, CONTENT_W, 12, 2.5, 2.5, 'F');
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, 55, CONTENT_W, 12, 2.5, 2.5, 'S');
  doc.setFont(FONT, 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...TEAL_DARK);
  doc.text('RESIT RASMI BAYARAN TAJAAN ANAK YATIM', M + 5, 62.6);
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text('Dokumen ini adalah bukti pembayaran yang sah', RIGHT - 5, 62.6, { align: 'right' });

  /* --- Kad maklumat penaja & anak --- */
  const cardY = 72;
  const cardH = 50;
  const cardW = (CONTENT_W - 6) / 2; // 84
  const leftX = M;
  const rightX = M + cardW + 6;

  sectionCard(doc, { x: leftX, y: cardY, w: cardW, h: cardH, title: 'MAKLUMAT PENAJA' });
  sectionCard(doc, { x: rightX, y: cardY, w: cardW, h: cardH, title: 'MAKLUMAT ANAK TAJAN' });

  const labelW = 19;
  const valueW = cardW - labelW - 8;
  const rowStart = cardY + 14.5;
  const rowGap = 5.6;

  field(doc, { label: 'Nama', value: payer.name, x: leftX + 4, y: rowStart, labelW, maxWidth: valueW });
  field(doc, { label: 'Emel', value: payer.email, x: leftX + 4, y: rowStart + rowGap, labelW, maxWidth: valueW });
  field(doc, { label: 'Telefon', value: payer.phone, x: leftX + 4, y: rowStart + rowGap * 2, labelW, maxWidth: valueW });

  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text('Alamat', leftX + 4, rowStart + rowGap * 3);
  doc.setFontSize(8.8);
  doc.setTextColor(...INK);
  const addressLines = doc.splitTextToSize(String(payer.address || '—'), valueW).slice(0, 2);
  doc.text(addressLines, leftX + 4 + labelW, rowStart + rowGap * 3);

  field(doc, { label: 'Nama', value: orphan.name, x: rightX + 4, y: rowStart, labelW, maxWidth: valueW });
  field(doc, { label: 'ID Anak', value: orphan.id, x: rightX + 4, y: rowStart + rowGap, labelW, maxWidth: valueW });
  field(doc, { label: 'Kod SC', value: orphan.scCode, x: rightX + 4, y: rowStart + rowGap * 2, labelW, maxWidth: valueW });
  field(doc, {
    label: 'Umur',
    value: orphan.age ? `${orphan.age} tahun${orphan.gender ? ` · ${orphan.gender}` : ''}` : orphan.gender,
    x: rightX + 4,
    y: rowStart + rowGap * 3,
    labelW,
    maxWidth: valueW,
  });
  field(doc, { label: 'Lokasi', value: orphan.location, x: rightX + 4, y: rowStart + rowGap * 4, labelW, maxWidth: valueW });
  field(doc, { label: 'Penjaga', value: orphan.guardian, x: rightX + 4, y: rowStart + rowGap * 5, labelW, maxWidth: valueW });

  /* --- Jadual butiran bayaran --- */
  const tableY = 130;
  const cols = { desc: M + 4, month: 104, method: 140, amount: RIGHT - 4 };

  doc.setFillColor(...TEAL);
  doc.roundedRect(M, tableY, CONTENT_W, 9, 2, 2, 'F');
  doc.rect(M, tableY + 5, CONTENT_W, 4, 'F');
  doc.setFont(FONT, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(255, 255, 255);
  doc.text('KETERANGAN', cols.desc, tableY + 5.8, { charSpace: 0.5 });
  doc.text('BULAN ANSURAN', cols.month, tableY + 5.8, { charSpace: 0.5 });
  doc.text('MOD BAYARAN', cols.method, tableY + 5.8, { charSpace: 0.5 });
  doc.text('JUMLAH', cols.amount, tableY + 5.8, { align: 'right', charSpace: 0.5 });

  const rowY = tableY + 9;
  const rowH = 17;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.roundedRect(M, rowY, CONTENT_W, rowH, 2, 2, 'S');

  doc.setFont(FONT, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...INK);
  doc.text(`Tajaan bulanan — ${fitText(doc, orphan.name, 72)}`, cols.desc, rowY + 6.6);
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...MUTED);
  doc.text(`Rujukan: ${payment.reference || 'Tiada'}`, cols.desc, rowY + 12.4);

  doc.setFont(FONT, 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...INK);
  doc.text(monthName(payment.month), cols.month, rowY + 6.6);
  doc.setFontSize(7.6);
  doc.setTextColor(...MUTED);
  doc.text(imported ? 'Tarikh terima tidak direkod' : `Diterima ${shortDate(payment.paidAt)}`, cols.month, rowY + 12.4);

  doc.setFontSize(8.8);
  doc.setTextColor(...INK);
  doc.text(fitText(doc, method, 44), cols.method, rowY + 6.6);

  doc.setFont(FONT, 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...TEAL_DARK);
  doc.text(money(amount), cols.amount, rowY + 6.6, { align: 'right' });
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text(monthsCovered > 1 ? `${monthsCovered} bulan (prabayar)` : '1 ansuran', cols.amount, rowY + 12.4, { align: 'right' });

  /* --- Jumlah dalam perkataan + kotak jumlah --- */
  const wordsY = rowY + rowH + 12;
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text('JUMLAH DALAM PERKATAAN', M, wordsY);
  doc.setFont(FONT, 'italic');
  doc.setFontSize(8.8);
  doc.setTextColor(...INK);
  doc.text(doc.splitTextToSize(amountInWords(amount), 96).slice(0, 2), M, wordsY + 5.4);

  const boxX = RIGHT - 68;
  const boxY = wordsY - 6;
  doc.setFillColor(...TEAL_DARK);
  doc.roundedRect(boxX, boxY, 68, 20, 2.5, 2.5, 'F');
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(204, 251, 241);
  doc.text('JUMLAH DIBAYAR', boxX + 5, boxY + 6.4, { charSpace: 0.6 });
  doc.setFont(FONT, 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text(money(amount), boxX + 63, boxY + 15, { align: 'right' });

  /* --- Metadata rekod --- */
  const metaY = boxY + 30;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(M, metaY, RIGHT, metaY);

  const metaRows = [
    ['ID rekod', imported ? 'Masterlist OrphanAid' : payment.id],
    ['Kaedah bayaran', method],
    ['Direkodkan oleh', imported ? 'Import masterlist' : actor],
    ['Tarikh rekod', imported ? 'Tidak direkod (data import)' : payment.createdAt ? stamp(new Date(payment.createdAt)) : stamp()],
  ];
  metaRows.forEach(([label, value], index) => {
    const y = metaY + 6 + index * 5.4;
    doc.setFont(FONT, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...MUTED);
    doc.text(label, M, y);
    doc.setFontSize(8.4);
    doc.setTextColor(...SLATE);
    doc.text(fitText(doc, value, 110), M + 38, y);
  });

  /* --- Cap DIBAYAR --- */
  const stampX = RIGHT - 56;
  const stampY = metaY + 6;
  doc.setDrawColor(...GREEN);
  doc.setLineWidth(0.6);
  doc.setLineDashPattern([2, 1.4], 0);
  doc.roundedRect(stampX, stampY, 56, 24, 3, 3, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFont(FONT, 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...GREEN);
  doc.text('DIBAYAR', stampX + 28, stampY + 11, { align: 'center', angle: -7 });
  doc.setFontSize(6.8);
  doc.text('SYRIA CARE', stampX + 28, stampY + 17.5, { align: 'center', angle: -7, charSpace: 0.6 });

  /* --- Tandatangan digital --- */
  const signY = 224;
  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...MUTED);
  doc.text('DISAHKAN OLEH', M, signY);

  doc.setFont(SERIF, 'italic');
  doc.setFontSize(15);
  doc.setTextColor(...TEAL_DARK);
  doc.text(fitText(doc, actor, 70), M + 2, signY + 15);

  doc.setDrawColor(...INK);
  doc.setLineWidth(0.3);
  doc.line(M, signY + 18, M + 72, signY + 18);

  doc.setFont(FONT, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...INK);
  doc.text(fitText(doc, actor, 72), M, signY + 24);

  doc.setFont(FONT, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...SLATE);
  doc.text('Pentadbir Sistem, Syria Care', M, signY + 29);

  doc.setFontSize(7.2);
  doc.setTextColor(...MUTED);
  doc.text(
    doc.splitTextToSize(
      `Ditandatangani secara digital pada ${stamp()}. Kesahihan dokumen boleh disemak menggunakan kod semakan di bawah.`,
      92,
    ),
    M,
    signY + 34.5,
  );

  /* --- Kod semakan & nota kaki --- */
  const verifyY = 272;
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(M, verifyY - 5, RIGHT, verifyY - 5);

  doc.setFont(FONT, 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...SLATE);
  doc.text(`Kod semakan dokumen: ${verificationCode(payment, no)}`, M, verifyY);

  doc.setFont(FONT, 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...MUTED);
  doc.text(
    doc.splitTextToSize(
      'Resit ini dijana secara automatik oleh Sistem Pengurusan Tajaan Syria Care dan sah tanpa tandatangan basah. Simpan salinan ini sebagai rujukan rekod tajaan anda.',
      CONTENT_W,
    ),
    M,
    verifyY + 5,
  );
  doc.text('Syria Care · Sistem Pengurusan Tajaan', RIGHT, PAGE_H - 8, { align: 'right' });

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
