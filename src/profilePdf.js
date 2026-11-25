/**
 * Profil Anak Yatim + Persetujuan Penaja (A4, 1 halaman).
 * Susun atur mengikut templat rasmi Syria Care (format D240670-U046).
 * Koordinat templat asal ialah 827 x 1169 px; S menukarkannya kepada pt.
 */
import { jsPDF } from 'jspdf';
import { agreementIntro, amountLabel, sponsorTerms, TERMS_LEAD } from './consentTerms.js';
import paperUrl from './assets/profile/paper.jpg?url';
import shadowUrl from './assets/profile/photo-shadow.png?url';
import syriaLogoUrl from './assets/profile/syriacare-logo.png?url';
import orphanAidLogoUrl from './assets/profile/orphanaid-logo.png?url';
import amiriUrl from './assets/fonts/Amiri-Regular.ttf?url';

const PAGE_W = 595.28;
const S = PAGE_W / 827;
const px = v => v * S;

const TEAL = [18, 92, 109];
const INK = [20, 28, 36];
const WHITE = [255, 255, 255];
const WAVE = [18, 92, 109];

const MONTHS = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];

// ─── Pembantu ──────────────────────────────────────────

function loadImage(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

async function loadFontBase64(url) {
  try {
    const buf = await (await fetch(url)).arrayBuffer();
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  } catch {
    return null;
  }
}

/** Potong foto ke nisbah kotak (seperti object-fit: cover) dan pulangkan data URL JPEG. */
function coverCrop(img, ratio) {
  const srcRatio = img.width / img.height;
  let sw = img.width, sh = img.height, sx = 0, sy = 0;
  if (srcRatio > ratio) { sw = img.height * ratio; sx = (img.width - sw) / 2; }
  else { sh = img.width / ratio; sy = (img.height - sh) * 0.25; }
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 900 / sw);
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

const ICON_PHONE = '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>';
const ICON_MAIL = '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>';

async function loadIcon(inner) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  if (!img) return null;
  // Some browsers (notably Safari) refuse to export a canvas that drew an SVG; the PDF then simply has no icon.
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    canvas.getContext('2d').drawImage(img, 0, 0, 128, 128);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/** "2026-12-10" -> "DISEMBER 2026" */
function monthYear(date) {
  const m = /^(\d{4})-(\d{2})/.exec(date || '');
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : '';
}

export function formatPeriod(orphan) {
  const start = monthYear(orphan.startDate);
  const end = monthYear(orphan.endDate);
  return start && end ? `${start} - ${end}` : 'BELUM DITETAPKAN';
}

function upper(v) { return String(v ?? '').trim().toUpperCase(); }

/** Tulis teks bercampur (biasa/tebal) dengan pembungkusan perkataan. Pulangkan y seterusnya. */
/**
 * Width of `text` as jsPDF actually draws it. getTextWidth() subtracts kerning (e.g. "AO", "YA") but text() draws
 * without it, so bold names measured short and swallowed the following space ("FRIENDSini").
 */
export function textWidth(doc, text) {
  const metrics = doc.getFont()?.metadata?.Unicode?.widths;
  if (!metrics) return doc.getTextWidth(text);
  const units = [...String(text)].reduce((sum, ch) => sum + (metrics[ch.charCodeAt(0)] ?? metrics[0] ?? 0), 0);
  return (units / (metrics.fof || 1)) * doc.getFontSize() / doc.internal.scaleFactor;
}

function drawRich(doc, segments, x, y, maxW, lineH) {
  // Break into lines first, then draw each line as runs of same-weight text, so spaces are part of the
  // drawn strings (drawing word by word could swallow a space, e.g. "YatimSyria").
  const tokens = [];
  segments.forEach(seg => {
    const text = typeof seg === 'string' ? seg : seg.t;
    const bold = typeof seg === 'object' && !!seg.b;
    text.split(/(\s+)/).filter(Boolean).forEach(tok => tokens.push({ tok: /^\s+$/.test(tok) ? ' ' : tok, bold }));
  });
  const width = t => { doc.setFont('helvetica', t.bold ? 'bold' : 'normal'); return textWidth(doc, t.tok); };
  const lines = [[]];
  let used = 0;
  tokens.forEach(t => {
    const line = lines[lines.length - 1];
    if (t.tok === ' ') { if (line.length) { line.push(t); used += width(t); } return; }
    const w = width(t);
    if (used + w > maxW && line.length) {
      while (line.length && line[line.length - 1].tok === ' ') line.pop();
      lines.push([t]);
      used = w;
    } else { line.push(t); used += w; }
  });
  lines.forEach(line => {
    const runs = [];
    line.forEach(t => { const last = runs[runs.length - 1]; if (last && last.bold === t.bold) last.tok += t.tok; else runs.push({ ...t }); });
    let cx = x;
    runs.forEach(r => {
      doc.setFont('helvetica', r.bold ? 'bold' : 'normal');
      // jsPDF drops leading spaces when drawing, so advance past them explicitly.
      const lead = r.tok.length - r.tok.trimStart().length;
      cx += lead * textWidth(doc, ' ');
      doc.text(r.tok.trimStart(), cx, y);
      cx += textWidth(doc, r.tok.trimStart());
    });
    y += lineH;
  });
  return y;
}

/** Keep at most `max` lines; if text was cut, end the last kept line with an ellipsis that still fits `width`. */
function clampLines(doc, lines, max, width) {
  if (lines.length <= max) return lines;
  const kept = lines.slice(0, max);
  let last = `${kept[max - 1]}…`;
  while (doc.getTextWidth(last) > width && last.length > 2) last = `${last.slice(0, -2).trimEnd()}…`;
  kept[max - 1] = last;
  return kept;
}

/**
 * Fit a label/value list into a column: each value first shrinks (down to a readable minimum), then wraps onto a
 * second line; rows below move down, and the row pitch tightens if the block would pass `bottom`.
 */
export function layoutInfoRows(doc, rows, { top, bottom, valueX, columnEnd, pitch, groupGap, size = 10.5, minSize = 9.5 }) {
  const colon = ': ';
  const fitted = rows.map(row => {
    const value = String(row.value ?? '-');
    let s = size;
    doc.setFont('helvetica', 'normal');
    for (; s > minSize; s -= 0.5) { doc.setFontSize(s); if (doc.getTextWidth(colon + value) <= columnEnd - valueX) break; }
    doc.setFontSize(s);
    const indent = doc.getTextWidth(colon);
    const lines = doc.getTextWidth(colon + value) <= columnEnd - valueX ? [value] : clampLines(doc, doc.splitTextToSize(value, columnEnd - valueX - indent), 3, columnEnd - valueX - indent);
    return { ...row, size: s, lines, indent, extra: (lines.length - 1) * s * 1.18 };
  });
  const gaps = fitted.filter(r => r.groupStart).length * groupGap;
  const needed = fitted.reduce((sum, r) => sum + pitch + r.extra, 0) - pitch + gaps;
  const step = needed > bottom - top ? Math.max(pitch * 0.72, pitch - (needed - (bottom - top)) / Math.max(1, fitted.length - 1)) : pitch;
  let y = top;
  return fitted.map((r, i) => {
    if (i > 0) y += step + fitted[i - 1].extra + (r.groupStart ? groupGap : 0);
    return { ...r, y };
  });
}

function dots(doc, x, y, cols, rows, gap, r) {
  doc.setFillColor(...TEAL);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) doc.circle(x + i * gap, y + j * gap, r, 'F');
}

function wave(doc, x, y, w, amp, count) {
  // satu garis gelombang sinus ringkas
  const steps = 24;
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push([x + (w * i) / steps, y + Math.sin((i / steps) * Math.PI * 2 * count) * amp]);
  doc.setDrawColor(...WAVE);
  doc.setLineWidth(0.9);
  for (let i = 1; i < pts.length; i++) doc.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
}

// ─── Penjana utama ─────────────────────────────────────

/**
 * @param {Object} orphan  rekod anak yatim
 * @param {Object} sponsor rekod penaja
 * @returns {Promise<jsPDF>}
 */
/**
 * `signature` (optional): { dataUrl, name, signedAt } fills the sponsor signature block of a digitally signed consent.
 */
export async function generateProfilePDF(orphan, sponsor = {}, signature = null) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  const [paper, shadow, syriaLogo, orphanAidLogo, photo, phoneIcon, mailIcon, amiri] = await Promise.all([
    loadImage(paperUrl), loadImage(shadowUrl), loadImage(syriaLogoUrl), loadImage(orphanAidLogoUrl),
    loadImage(orphan.image), loadIcon(ICON_PHONE), loadIcon(ICON_MAIL), loadFontBase64(amiriUrl),
  ]);

  let arabicReady = false;
  if (amiri) {
    try {
      doc.addFileToVFS('Amiri-Regular.ttf', amiri);
      doc.addFont('Amiri-Regular.ttf', 'Amiri', 'normal');
      arabicReady = true;
    } catch { /* guna fon asal */ }
  }

  // ── Latar kertas ──
  if (paper) doc.addImage(paper, 'JPEG', 0, 0, W, H);
  else { doc.setFillColor(238, 238, 233); doc.rect(0, 0, W, H, 'F'); }

  // ── Panel teal atas ──
  doc.setFillColor(...TEAL);
  doc.roundedRect(px(30), -px(60), px(742), px(412) + px(60), px(46), px(46), 'F');

  // bulatan hiasan
  doc.setDrawColor(190, 200, 205);
  doc.setLineWidth(1.1);
  [40, 70, 100, 130].forEach(r => doc.circle(px(283), px(0), px(r), 'S'));
  doc.setFillColor(238, 238, 233);
  doc.rect(0, 0, px(30), px(500), 'F');
  if (paper) doc.addImage(paper, 'JPEG', 0, 0, px(30), H, undefined, 'FAST');
  dots(doc, px(15), px(243), 4, 6, px(14), 0.9);

  // logo
  if (orphanAidLogo) doc.addImage(orphanAidLogo, 'PNG', px(445), px(29), px(132), px(132) * (orphanAidLogo.height / orphanAidLogo.width));
  if (syriaLogo) doc.addImage(syriaLogo, 'PNG', px(595), px(17), px(140), px(140) * (syriaLogo.height / syriaLogo.width));

  // tajuk menegak
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(15);
  doc.setTextColor(...TEAL);
  const year = (orphan.startDate || '').slice(0, 4) || String(new Date().getFullYear());
  doc.text(`PROFIL ANAK YATIM ${year}`, px(806), px(35), { angle: -90, charSpace: 1 });

  // nama
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  const name = upper(orphan.name) || 'ANAK YATIM';
  // Shrink to fit one line; long names wrap onto two lines (growing upward) instead of running under the photo.
  const nameBox = px(395);
  let size = 27;
  doc.setFontSize(size);
  while (doc.getTextWidth(name) > nameBox && size > 20) { size -= 1; doc.setFontSize(size); }
  let nameLines = [name];
  if (doc.getTextWidth(name) > nameBox) {
    for (size = 20; size >= 14; size -= 1) { doc.setFontSize(size); nameLines = doc.splitTextToSize(name, nameBox); if (nameLines.length <= 2) break; }
    nameLines = nameLines.slice(0, 2);
  }
  nameLines.forEach((line, i) => doc.text(line, px(78), px(160) - (nameLines.length - 1 - i) * size * 1.12));

  if (orphan.arabicName) {
    const ar = String(orphan.arabicName).trim();
    if (arabicReady) {
      doc.setFont('Amiri', 'normal');
      doc.setFontSize(23);
      const w = doc.getTextWidth(ar);
      doc.text(ar, px(94) + w, px(262), { align: 'right', lang: 'ar' });
      doc.setFont('helvetica', 'normal');
      doc.text('(', px(80), px(262));
      doc.text(')', px(94) + w + 2, px(262));
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('TEMPOH TAJAAN', px(89), px(336));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(15);
  doc.text(formatPeriod(orphan), px(89), px(362));

  // foto
  const phX = px(488), phY = px(113), phW = px(210), phH = px(243);
  if (shadow) doc.addImage(shadow, 'PNG', phX - px(4), phY - px(2), phW + px(14), phH + px(16));
  doc.setFillColor(...WHITE);
  doc.rect(phX - 1.2, phY - 1.2, phW + 2.4, phH + 2.4, 'F');
  if (photo) {
    try { doc.addImage(coverCrop(photo, phW / phH), 'JPEG', phX, phY, phW, phH); } catch { /* photo unavailable: leave the frame empty */ }
  } else {
    doc.setFillColor(214, 222, 224);
    doc.rect(phX, phY, phW, phH, 'F');
    doc.setTextColor(...TEAL);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(34);
    const initials = upper(orphan.name).split(/\s+/).map(n => n[0]).slice(0, 2).join('') || 'AY';
    doc.text(initials, phX + phW / 2, phY + phH / 2 + 10, { align: 'center' });
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('GAMBAR BELUM DIMUAT NAIK', phX + phW / 2, phY + phH / 2 + 28, { align: 'center' });
  }

  // ── Lajur kiri: maklumat anak yatim ──
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('MAKLUMAT ANAK', px(52), px(452));
  doc.text('YATIM', px(52), px(479));

  const rows = [
    { label: 'KOD', value: upper(orphan.scCode || orphan.id) || '-' },
    { label: 'JANTINA', value: upper(orphan.gender) === 'PEREMPUAN' ? 'PEREMPUAN' : 'LELAKI' },
    { label: 'TAHUN LAHIR', value: orphan.yearOfBirth ? String(orphan.yearOfBirth) : '-' },
    { label: 'TEMPAT TINGGAL', value: upper(orphan.location) || '-' },
    { label: 'UMUR', value: orphan.age ? `${orphan.age} TAHUN` : '-' },
    { label: 'NAMA AYAH', value: upper(orphan.fatherName) || '-', groupStart: true },
    { label: 'STATUS', value: upper(orphan.fatherStatus) || 'MENINGGAL DUNIA' },
    { label: 'NAMA IBU', value: upper(orphan.motherName) || '-' },
    { label: 'STATUS', value: upper(orphan.motherStatus) || 'HIDUP' },
  ];
  // Values stay inside the left column (it ends before the divider at x=407) and above the sponsor block.
  const placed = layoutInfoRows(doc, rows, { top: px(518), bottom: px(772), valueX: px(190), columnEnd: px(396), pitch: px(26), groupGap: px(21) });
  placed.forEach(r => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(r.label, px(52), r.y);
    doc.setFontSize(r.size);
    doc.text(': ', px(190), r.y);
    r.lines.forEach((line, i) => doc.text(line, px(190) + r.indent, r.y + i * r.size * 1.18));
  });

  // gelombang hiasan kiri
  [790, 807, 824].forEach(y => wave(doc, px(0), px(y), px(40), px(5), 2));

  // maklumat penaja
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('MAKLUMAT PENAJA:', px(56), px(806));
  doc.setDrawColor(...TEAL);
  doc.setLineWidth(1.4);
  doc.line(px(56), px(812), px(190), px(812));
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.5);
  doc.line(px(190), px(812), px(226), px(812));

  doc.setFontSize(17);
  const sponsorName = upper(sponsor.name || sponsor.sponsorName || orphan.sponsorName) || '-';
  let sponsorSize = 17;
  let sponsorLines = [];
  for (; sponsorSize >= 11; sponsorSize -= 1) { doc.setFontSize(sponsorSize); sponsorLines = doc.splitTextToSize(sponsorName, px(320)); if (sponsorLines.length <= 2) break; }
  sponsorLines = clampLines(doc, sponsorLines, 2, px(320));
  doc.text(sponsorLines, px(61), px(873), { lineHeightFactor: 1.15 });

  const phone = sponsor.phone || sponsor.tel || sponsor.sponsorTel || orphan.sponsorTel || '';
  const email = sponsor.email || sponsor.sponsorEmail || orphan.sponsorEmail || '';
  const contact = (cy, icon, text) => {
    doc.setFillColor(...TEAL);
    doc.circle(px(71), px(cy), px(18), 'F');
    if (icon) try { doc.addImage(icon, 'PNG', px(71) - px(8.5), px(cy) - px(8.5), px(17), px(17)); } catch { /* draw without the icon */ }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(text || '-', px(107), px(cy + 5));
  };
  const lowerY = sponsorLines.length > 1 ? Math.round((sponsorSize * 1.15) / S) : 0;
  contact(941 + lowerY, phoneIcon, phone);
  contact(994 + lowerY, mailIcon, email);

  // garis menegak pemisah
  doc.setFillColor(...TEAL);
  doc.rect(px(407), px(455), px(3), px(590), 'F');

  // ── Lajur kanan: persetujuan penaja ──
  const rx = px(438), rw = px(335);
  doc.setTextColor(...INK);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PERSETUJUAN PENAJA', rx, px(452));
  wave(doc, px(762), px(437), px(60), px(6), 2);
  wave(doc, px(762), px(460), px(60), px(6), 2);
  wave(doc, px(762), px(483), px(60), px(6), 2);

  doc.setFontSize(8.6);
  const L = 12;
  const amount = Number(orphan.monthlyAmount || sponsor.monthly || 0);
  const rm = amountLabel(amount);

  let y = px(478);
  y = drawRich(doc, agreementIntro(sponsorName), rx, y, px(310), L);
  y += 12;
  y = drawRich(doc, [TERMS_LEAD], rx, y, rw, L);
  y += 6;

  const terms = sponsorTerms(rm);
  terms.forEach((segs, i) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.text(`${i + 1}.`, rx, y);
    doc.setFontSize(8.6);
    y = drawRich(doc, segs, rx + 10, y, rw - 10, L);
    y += 17;
  });

  // tandatangan
  const sy = Math.max(y + 10, px(982));
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.text('TANDATANGAN:', px(451), sy);
  doc.text('NAMA PENAJA:', px(451), sy + px(51));
  doc.text('TARIKH', px(451), sy + px(65));
  doc.text(':', px(540), sy + px(65));
  if (signature?.dataUrl) {
    try { doc.addImage(signature.dataUrl, 'PNG', px(548), sy - px(30), px(118), px(48)); } catch { /* leave the block empty if the image cannot be read */ }
    doc.setFontSize(8.6);
    const room = px(790) - px(548);
    let signer = String(signature.name || '').trim();
    while (signer.length > 1 && doc.getTextWidth(signer) > room) signer = `${signer.slice(0, -2)}…`;
    doc.text(signer, px(548), sy + px(51));
    const when = signature.signedAt ? new Date(signature.signedAt).toLocaleString('ms-MY', { dateStyle: 'long', timeStyle: 'short' }) : '';
    doc.text(when, px(548), sy + px(65));
    doc.setFontSize(6.5);
    doc.setTextColor(110, 120, 125);
    doc.text('Ditandatangani secara digital', px(548), sy + px(80));
    doc.setTextColor(...INK);
  }

  // ── Panel teal bawah ──
  doc.setFillColor(...TEAL);
  doc.roundedRect(0, px(1077), px(800), H - px(1077) + 40, px(40), px(40), 'F');
  dots(doc, px(792), px(962), 2, 6, px(20), 0.9);
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('KEGUNAAN PEJABAT', W / 2 - 14, px(1108), { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.text('DITERIMA OLEH :', px(40), px(1134));
  doc.text('TARIKH :', px(40), px(1151));
  const ref = [upper(orphan.scCode || orphan.id), upper(sponsor.code || sponsor.id)].filter(Boolean).join('/');
  doc.text(`RUJUKAN: ${ref}`, px(787), px(1134), { align: 'right' });

  doc.setProperties({ title: `Profil ${orphan.name || 'Anak Yatim'} (${orphan.scCode || orphan.id || ''})`.replace(' ()', ''), subject: `Profil Anak Yatim ${year}`, author: 'Syria Care' });
  return doc;
}

export async function downloadProfilePDF(orphan, sponsor, signature = null) {
  const doc = await generateProfilePDF(orphan, sponsor, signature);
  const filename = `${orphan.scCode || orphan.id} - ${orphan.name}${signature ? ' (ditandatangani)' : ''}.pdf`;
  doc.save(filename);
  return filename;
}

export async function previewProfilePDF(orphan, sponsor, signature = null) {
  const doc = await generateProfilePDF(orphan, sponsor, signature);
  return URL.createObjectURL(doc.output('blob'));
}
