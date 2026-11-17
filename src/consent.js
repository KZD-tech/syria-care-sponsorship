export function getConsentStatus(orphan) {
  if (!orphan.sponsorId) return 'not_assigned';
  if (orphan.consent?.signedAt) return 'signed';
  if (orphan.consent?.emailStatus === 'sent') return 'pending';
  return 'draft';
}

export function consentEmail(orphan, sponsor) {
  return {
    to: sponsor.email,
    subject: `Persetujuan Tajaan ${orphan.name} — Syria Care`,
    body: `Assalamualaikum ${sponsor.name},\n\nTerima kasih kerana menaja ${orphan.name} untuk tempoh ${orphan.durationMonths} bulan. Sila semak profil anak tajaan dan surat persetujuan, kemudian lengkapkan tandatangan digital anda dalam sistem Syria Care.\n\nSila log masuk ke akaun penaja untuk menandatangani dokumen.\n\nTerima kasih.`,
  };
}

export function validateSignature({ consent, signature, name }) {
  if (!consent) return 'Sila baca dan tandakan kotak persetujuan.';
  if (!signature) return 'Sila lukis tandatangan atau taip nama anda.';
  if (!name.trim()) return 'Sila masukkan nama penuh penandatangan.';
  return '';
}
