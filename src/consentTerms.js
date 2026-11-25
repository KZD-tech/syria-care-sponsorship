// The wording a sponsor agrees to. Shared by the profile PDF and the signing page so the two can never drift apart.
// A segment is plain text or { t, b: true } for bold text.
export const CONTACT = { email: 'orphan@syriacare.org.my', phone: '011 - 210 04807' };
export const TERMS_LEAD = 'Saya juga bersetuju dengan syarat-syarat berikut:';

export const agreementIntro = name => ['Adalah saya ', { t: name, b: true }, ' ini bersetuju untuk menaja Anak Yatim Syria seperti yang telah diperuntukkan.'];

export function sponsorTerms(rm) {
  return [
    ['Memastikan bayaran bulanan (', { t: rm, b: true }, ') dibuat pada selewat-lewatnya ', { t: '25hb setiap bulan', b: true }, ' sehingga selesai tempoh perjanjian. (untuk tajaan secara bulanan sahaja)'],
    ['Mengirim maklumat pembayaran setiap bulan sama ada melalui e-mail ', { t: CONTACT.email, b: true }, ' atau whatsapp/SMS ', { t: `${CONTACT.phone}.`, b: true }],
    ['Sebarang kelewatan pembayaran perlu dimaklumkan terus kepada Koordinator Projek.'],
    ['Jika berlakunya perkara di luar jangkaan seperti perpindahan, kehilangan atau kematian anak yatim yang ditaja, pihak Syria Care akan memaklumkan kepada penaja dan tajaan akan disambung kepada anak yatim yang baru.'],
    ['Pembatalan kontrak hanya boleh dilakukan dengan notis bertulis DUA (2) bulan sebelum tarikh pembatalan dan tertakluk kepada persetujuan bersama di antara pihak pengurusan Syria Care dan penaja.'],
  ];
}

/** 'RM300' (as printed on the profile) or the blank 'RM____' when no amount is set. */
export const amountLabel = amount => (Number(amount) > 0 ? `RM${Number(amount)}` : 'RM____');
