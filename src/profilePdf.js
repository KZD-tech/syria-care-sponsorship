/**
 * Profile PDF Generator for Syria Care Orphan Sponsorship System
 * Auto-generates orphan profile + sponsorship agreement PDF from system data.
 * Based on Syria Care's actual PDF template (D240670-U046 format).
 */
import { jsPDF } from 'jspdf';

// ─── Helpers ───────────────────────────────────────────

function loadImageAsync(src) {
  return new Promise(resolve => {
    if (!src) return resolve(null);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function getInitials(name) {
  return name.split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase();
}

// ─── Main Generator ────────────────────────────────────

/**
 * Generate orphan profile + agreement PDF.
 * @param {Object} orphan - orphan record from data.js
 * @param {Object} sponsor - sponsor record
 * @returns {Promise<jsPDF>}
 */
export async function generateProfilePDF(orphan, sponsor = {}) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();   // 595.28
  const H = doc.internal.pageSize.getHeight();  // 841.89
  const TEAL = [19, 93, 111];
  const LIGHT = [244, 248, 249];
  const SLATE = [100, 116, 139];
  const BORDER = [226, 232, 240];

  // ─── TOP BANNER ────────────────────────────────────
  doc.setFillColor(...TEAL);
  doc.rect(0, 0, W, 90, 'F');
  
  doc.setFontSize(28);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text(orphan.name || 'ANAK YATIM', 40, 50);
  
  // Arabic name (if available)
  if (orphan.arabicName) {
    doc.setFontSize(14);
    doc.setFont('helvetica', 'normal');
    doc.text(orphan.arabicName, 40, 72);
  }

  // Profile label (right side of banner)
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('PROFIL ANAK YATIM 2026', W - 60, 30, { align: 'right' });
  
  // Period
  const period = orphan.endOfContract 
    ? `${orphan.endOfContract} ${orphan.contractYear || ''} - ...` 
    : '';
  if (period) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(`TEMPOH TAJAAN`, W - 60, 50, { align: 'right' });
    doc.text(period.trim(), W - 60, 62, { align: 'right' });
  }

  // ─── PHOTO (right side, below banner) ──────────────
  const photoX = W - 180;
  const photoY = 110;
  const photoW = 140;
  const photoH = 160;

  doc.setFillColor(...LIGHT);
  doc.roundedRect(photoX, photoY, photoW, photoH, 8, 8, 'F');
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(1);
  doc.roundedRect(photoX, photoY, photoW, photoH, 8, 8, 'S');

  // Try to load photo image
  let photoLoaded = false;
  if (orphan.image) {
    const img = await loadImageAsync(orphan.image);
    if (img) {
      try {
        doc.addImage(img, 'JPEG', photoX + 5, photoY + 5, photoW - 10, photoH - 10);
        photoLoaded = true;
      } catch (e) {
        // fall through to placeholder
      }
    }
  }

  if (!photoLoaded) {
    // Placeholder with initials
    doc.setFontSize(36);
    doc.setTextColor(...SLATE);
    doc.setFont('helvetica', 'bold');
    doc.text(getInitials(orphan.name || 'AY'), photoX + photoW / 2, photoY + photoH / 2 + 12, { align: 'center' });
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('Photo', photoX + photoW / 2, photoY + photoH / 2 + 30, { align: 'center' });
  }

  // Photo reference code below photo
  if (orphan.photoId) {
    doc.setFontSize(8);
    doc.setTextColor(...SLATE);
    doc.text(`Ref: ${orphan.photoId}`, photoX + photoW / 2, photoY + photoH + 15, { align: 'center' });
  }

  // ─── LEFT: MAKLUMAT ANAK YATIM ─────────────────────
  let y = 120;
  doc.setFillColor(...TEAL);
  doc.roundedRect(40, y, 340, 24, 4, 4, 'F');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('MAKLUMAT ANAK YATIM', 52, y + 16);
  y += 40;

  const infoRows = [
    ['KOD', orphan.scCode || orphan.id],
    ['JANTINA', orphan.gender === 'Perempuan' ? 'PEREMPUAN' : 'LELAKI'],
    ['TAHUN LAHIR', orphan.yearOfBirth ? String(orphan.yearOfBirth) : ''],
    ['TEMPAT TINGGAL', orphan.location || ''],
    ['UMUR', orphan.age ? `${orphan.age} TAHUN` : ''],
    ['NAMA AYAH', orphan.fatherName || ''],
    ['STATUS', 'MENINGGAL DUNIA'],
    ['NAMA IBU', orphan.motherName || ''],
    ['STATUS IBU', 'HIDUP'],
  ];

  doc.setFontSize(10);
  infoRows.forEach(([label, value]) => {
    doc.setTextColor(...SLATE);
    doc.setFont('helvetica', 'bold');
    doc.text(label, 50, y);
    doc.text(':', 150, y);
    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.text(value || '-', 160, y);
    y += 20;
  });

  // ─── RIGHT: PERSETUJUAN PENAJA ─────────────────────
  y = 120;
  doc.setFillColor(...TEAL);
  doc.roundedRect(400, y, 155, 24, 4, 4, 'F');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.text('PERSETUJUAN PENAJA', 412, y + 16);
  y += 40;

  // Agreement text (compact for right column)
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  
  const agreeText = `Adalah saya ${sponsor.name || '________________'} bersetuju untuk menaja Anak Yatim Syria seperti yang telah diperuntukkan.`;
  const agreeLines = doc.splitTextToSize(agreeText, 140);
  doc.text(agreeLines, 400, y);
  y += agreeLines.length * 12 + 8;

  doc.text('Saya juga bersetuju dengan syarat-syarat berikut:', 400, y);
  y += 14;

  const terms = [
    '1. Memastikan bayaran bulanan (RM300) dibuat selewat-lewatnya 25hb setiap bulan sehingga selesai tempoh perjanjian.',
    '2. Mengirim maklumat pembayaran setiap bulan melalui e-mail orphan@syriacare.org.my atau WhatsApp/SMS 011-210 04807.',
    '3. Sebarang kelewatan pembayaran perlu dimaklumkan terus kepada Koordinator Projek.',
    '4. Jika berlakunya perkara di luar jangkaan seperti perpindahan, kehilangan atau kematian anak yatim, pihak Syria Care akan memaklumkan dan tajaan disambung kepada anak yatim baru.',
    '5. Pembatalan kontrak hanya boleh dilakukan dengan notis bertulis DUA (2) bulan sebelum tarikh dan tertakluk kepada persetujuan Syria Care dan penaja.',
  ];

  terms.forEach(term => {
    const lines = doc.splitTextToSize(term, 145);
    doc.text(lines, 400, y);
    y += lines.length * 11 + 4;
  });

  // ─── TANDATANGAN SECTION ───────────────────────────
  y = Math.max(y, 560);
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.5);
  doc.line(40, y, W - 40, y);
  y += 20;

  // Signature area
  doc.setFontSize(10);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'bold');
  doc.text('TANDATANGAN PENAJA:', 200, y);
  y += 40;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.8);
  doc.line(120, y, 350, y);
  doc.setFontSize(8);
  doc.setTextColor(...SLATE);
  doc.setFont('helvetica', 'normal');
  doc.text('Tandatangan Digital', 160, y + 12);

  y += 30;
  doc.text('NAMA PENAJA:', 60, y);
  doc.text(sponsor.name || '________________', 160, y);
  y += 16;
  doc.text('TARIKH:', 60, y);
  doc.text('________________', 160, y);

  // ─── BOTTOM: MAKLUMAT PENAJA ───────────────────────
  y = 700;
  doc.setFillColor(...LIGHT);
  doc.roundedRect(40, y, 250, 80, 6, 6, 'F');
  doc.setFontSize(9);
  doc.setTextColor(...TEAL);
  doc.setFont('helvetica', 'bold');
  doc.text('MAKLUMAT PENAJA:', 52, y + 16);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(sponsor.name || '-', 52, y + 32);
  doc.text(sponsor.phone || sponsor.sponsorTel || '-', 52, y + 46);
  doc.text(sponsor.email || sponsor.sponsorEmail || '-', 52, y + 60);

  // ─── BOTTOM RIGHT: KEGUNAAN PEJABAT ────────────────
  doc.setFillColor(...LIGHT);
  doc.roundedRect(310, y, 245, 80, 6, 6, 'F');
  doc.setFontSize(9);
  doc.setTextColor(...TEAL);
  doc.setFont('helvetica', 'bold');
  doc.text('KEGUNAAN PEJABAT', 322, y + 16);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('DITERIMA OLEH:', 322, y + 32);
  doc.text('TARIKH:', 322, y + 46);
  doc.text(`RUJUKAN: ${orphan.scCode || orphan.id}`, 322, y + 60);

  // ─── FOOTER ────────────────────────────────────────
  doc.setFontSize(7);
  doc.setTextColor(...SLATE);
  doc.text('Syria Care — Sistem Pengurusan Tajaan Anak Yatim', W / 2, H - 15, { align: 'center' });

  return doc;
}

/**
 * Download the profile PDF.
 */
export async function downloadProfilePDF(orphan, sponsor) {
  const doc = await generateProfilePDF(orphan, sponsor);
  const filename = `${orphan.scCode || orphan.id} - ${orphan.name}.pdf`;
  doc.save(filename);
  return filename;
}

/**
 * Generate and return PDF as blob URL (for preview in browser).
 */
export async function previewProfilePDF(orphan, sponsor) {
  const doc = await generateProfilePDF(orphan, sponsor);
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}
