import { jsPDF } from 'jspdf';

function loadLogo() {
  return new Promise((resolve, reject) => {
    const logo = new Image();
    logo.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = logo.naturalWidth;
      canvas.height = logo.naturalHeight;
      canvas.getContext('2d').drawImage(logo, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    logo.onerror = reject;
    logo.src = '/syria-care-logo.png';
  });
}

export async function downloadConsentPdf({ orphan, sponsor, signature, signerName, signedAt }) {
  const doc = new jsPDF();
  const money = n => `RM ${Number(n).toLocaleString('ms-MY')}`;
  const date = d => new Date(`${d}T00:00:00`).toLocaleDateString('ms-MY', { day: 'numeric', month: 'long', year: 'numeric' });
  try { doc.addImage(await loadLogo(), 'PNG', 20, 14, 36, 27); } catch { /* Text PDF remains available if image loading fails. */ }
  doc.setTextColor(30, 41, 59);
  doc.setFontSize(15);
  doc.text('SURAT PERSETUJUAN PENAJAAN', 105, 50, { align: 'center' });
  doc.setFontSize(11);
  doc.text(`Rujukan: SC-${orphan.id}`, 20, 65);
  doc.text(`Nama penaja: ${sponsor.name}`, 20, 75);
  doc.text(`Emel: ${sponsor.email}`, 20, 83);
  doc.text(`Anak tajaan: ${orphan.name} (${orphan.id})`, 20, 95);
  doc.text(`Tempoh tajaan: ${orphan.durationMonths} bulan`, 20, 103);
  doc.text(`Tempoh: ${date(orphan.startDate)} hingga ${date(orphan.endDate)}`, 20, 111);
  doc.text(`Bayaran bulanan: ${money(orphan.monthlyAmount || sponsor.monthly)}`, 20, 119);
  doc.setFontSize(10);
  const terms = `Saya bersetuju menaja ${orphan.name} bagi tempoh di atas dan membuat bayaran setiap bulan. Saya memberi kebenaran kepada Syria Care untuk memproses maklumat saya bagi tujuan pengurusan program. Saya akan menjaga kerahsiaan maklumat dan gambar anak tajaan daripada pihak yang tidak dibenarkan.`;
  doc.text(doc.splitTextToSize(terms, 170), 20, 135);
  if (signature?.startsWith('data:image/')) doc.addImage(signature, 'PNG', 20, 185, 55, 25);
  doc.setFontSize(11);
  doc.text(`Nama penandatangan: ${signerName}`, 20, 225);
  doc.text(`Tarikh: ${signedAt ? new Date(signedAt).toLocaleString('ms-MY') : 'Belum ditandatangani'}`, 20, 233);
  doc.save(`Persetujuan-${orphan.id}.pdf`);
  return `Persetujuan-${orphan.id}.pdf`;
}
