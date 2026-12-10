// The system's WhatsApp messages: which ones exist, which {{placeholders}} each may use, and the default wording.
// Pure data (no Deno), shared by the server functions and the admin screen. Admins may override the wording in the app
// (table message_templates); an override is used only if it passes validateBody, otherwise the default is sent.

export type MsgVar = { id: string; label: string; sample: string; required?: boolean };
export type MsgDef = { key: string; label: string; when: string; vars: MsgVar[]; body: string; linkNote?: string; channel?: 'email'; single?: boolean };

const sponsor: MsgVar = { id: 'sponsor', label: 'Nama penaja', sample: 'Puan Aminah' };

export const MESSAGE_DEFS: MsgDef[] = [
  {
    key: 'payment_reminder', label: 'Peringatan bayaran bulanan', when: 'Dihantar dari halaman Peringatan apabila ada bayaran belum dijelaskan.',
    vars: [sponsor, { id: 'bulan', label: 'Bulan dan tahun', sample: 'Disember 2026' }, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad, Fatimah' }, { id: 'jumlah', label: 'Jumlah', sample: 'RM 300' }],
    linkNote: 'Pautan bayar dilampirkan sendiri pada baris terakhir.',
    body: 'Assalamualaikum {{sponsor}},\n\nPeringatan mesra untuk sumbangan tajaan bulan {{bulan}}:\n\nAnak tajaan: {{anak}}\nJumlah: {{jumlah}}\n\nJika sudah membuat bayaran, sila kongsikan bukti bayaran.\n\nTerima kasih atas sokongan anda.\nSyria Care',
  },
  {
    key: 'contract_renewal', label: 'Peringatan sambung tajaan (bayaran manual)', when: 'Apabila tempoh tajaan hampir tamat dan penaja membayar secara manual.',
    vars: [sponsor, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad' }, { id: 'tarikh', label: 'Tarikh tamat', sample: '31 Januari 2027' }],
    linkNote: 'Pautan jawapan dilampirkan sendiri pada baris terakhir.',
    body: 'Assalamualaikum {{sponsor}},\n\nTempoh tajaan {{anak}} akan tamat pada {{tarikh}}.\n\nAdakah tuan/puan bersetuju untuk menyambung tajaan dengan kontrak baharu?\nSila balas SETUJU atau TIDAK.\n\nSyria Care',
  },
  {
    key: 'autodebit_renewal', label: 'Peringatan sambung tajaan (potongan automatik)', when: 'Apabila tempoh tajaan hampir tamat dan bayaran melalui potongan automatik.',
    vars: [sponsor, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad' }, { id: 'tarikh', label: 'Tarikh tamat', sample: '31 Januari 2027' }],
    linkNote: 'Pautan jawapan dilampirkan sendiri pada baris terakhir.',
    body: 'Assalamualaikum {{sponsor}},\n\nTajaan {{anak}} dibayar melalui potongan automatik dan tamat pada {{tarikh}}.\n\nBagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat, sila balas SETUJU jika ingin menyambung atau TIDAK jika tidak menyambung.\n\nSyria Care',
  },
  {
    key: 'consent', label: 'Pautan surat persetujuan', when: 'Dihantar dari halaman Surat Persetujuan.',
    vars: [sponsor, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad' }, { id: 'pautan', label: 'Pautan tandatangan', sample: 'https://syria-care-sponsorship.vercel.app/tandatangan/…', required: true }, { id: 'ayat_sah', label: 'Ayat tempoh sah pautan (automatik)', sample: 'Pautan ini sah sehingga 31 Disember 2026 dan hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.' }],
    body: 'Assalamualaikum {{sponsor}},\n\nTerima kasih kerana menaja {{anak}} melalui Syria Care.\n\nSila semak profil anak tajaan dan sahkan persetujuan tuan/puan secara digital melalui pautan ini:\n{{pautan}}\n\n{{ayat_sah}}\nJika ada soalan, hubungi orphan@syriacare.org.my.\n\nJazakallahu khairan.\nSyria Care',
  },
  {
    key: 'pay_link_bayar', label: 'Pautan bayar', when: 'Dihantar dari profil penaja ("Hantar pautan bayar").',
    vars: [sponsor, { id: 'pautan', label: 'Pautan bayar', sample: 'https://syria-care-sponsorship.vercel.app/bayar/…', required: true }],
    body: 'Assalamualaikum {{sponsor}},\n\nBerikut pautan untuk membayar tajaan anak yatim secara dalam talian.\n\n{{pautan}}\n\nPautan ini peribadi, jangan kongsikan kepada orang lain.\n\nJazakallahu khairan.\nSyria Care',
  },
  {
    key: 'pay_link_daftar', label: 'Jemputan potongan bulanan (Direct Debit)', when: 'Dihantar dari profil penaja ("Hantar jemputan potongan bulanan").',
    vars: [sponsor, { id: 'pautan', label: 'Pautan pendaftaran', sample: 'https://syria-care-sponsorship.vercel.app/bayar/…', required: true }],
    body: 'Assalamualaikum {{sponsor}},\n\nUntuk memudahkan tuan/puan, kami sediakan pilihan potongan bulanan automatik daripada akaun bank bagi tajaan anak yatim. Daftar sekali sahaja melalui bank anda. Ada caj pendaftaran bank RM1.00 sekali sahaja (tidak dikembalikan), dan kelulusan bank mengambil 3 hingga 5 hari bekerja. Potongan dibuat pada awal setiap bulan dan tarikhnya tidak boleh dipilih. Ini pilihan sahaja; bayaran manual boleh diteruskan.\n\n{{pautan}}\n\nPautan ini peribadi, jangan kongsikan kepada orang lain.\n\nJazakallahu khairan.\nSyria Care',
  },
  {
    key: 'receipt', label: 'Resit bayaran', when: 'Dihantar dari halaman Bayaran bersama PDF resit.',
    vars: [sponsor, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad' }, { id: 'bulan', label: 'Bulan dan tahun', sample: 'Disember 2026' }, { id: 'jumlah', label: 'Jumlah', sample: 'RM 300.00' }, { id: 'tarikh_ayat', label: 'Tarikh bayaran (automatik, mungkin kosong)', sample: ' pada 5 Disember 2026' }, { id: 'resit', label: 'No. resit', sample: 'SC-2026-0123', required: true }],
    body: 'Assalamualaikum {{sponsor}},\n\nTerima kasih. Sumbangan tajaan {{anak}} bagi {{bulan}} sebanyak {{jumlah}} telah diterima{{tarikh_ayat}}.\nNo. resit: {{resit}}. Resit rasmi dilampirkan.\n\nJazakallahu khairan.\nSyria Care',
  },
  // Emails: only the subject and the opening/closing paragraphs are editable; buttons, tables and links stay fixed in templates.ts.
  {
    key: 'email_reminder_subject', channel: 'email', single: true, label: 'Emel peringatan: subjek', when: 'Subjek emel peringatan bayaran bulanan. Nilai dalam subjek ditulis dengan huruf besar.',
    vars: [{ id: 'tertunggak', label: 'Awalan [TERTUNGGAK] (hanya jika ada bayaran tertunggak)', sample: '[TERTUNGGAK] ' }, { id: 'bulan', label: 'Bulan dan tahun', sample: 'DISEMBER 2026' }],
    body: '{{tertunggak}}PERINGATAN SUMBANGAN TAJAAN {{bulan}} - SYRIA CARE',
  },
  {
    key: 'email_renewal_subject', channel: 'email', single: true, label: 'Emel sambungan tajaan: subjek', when: 'Subjek emel yang hanya meminta penaja menyambung tajaan (tiada bayaran).',
    vars: [], body: 'SAMBUNGAN TAJAAN ANAK YATIM SYRIA - SYRIA CARE',
  },
  {
    key: 'email_reminder_intro', channel: 'email', label: 'Emel peringatan dan sambungan: perenggan pembuka', when: 'Perenggan selepas "Assalamualaikum", sebelum senarai tajaan.',
    vars: [sponsor], body: 'Terima kasih atas sokongan berterusan tuan/puan kepada anak yatim Syria melalui Syria Care.',
  },
  {
    key: 'email_reminder_outro', channel: 'email', label: 'Emel peringatan: perenggan penutup bayaran', when: 'Ayat selepas butang bayar, mengenai bukti pembayaran.',
    vars: [{ id: 'whatsapp', label: 'Nombor WhatsApp Syria Care', sample: '011-2100 4807' }],
    body: 'Jika pembayaran telah dibuat, sila kongsikan salinan bukti pembayaran melalui WhatsApp {{whatsapp}} atau balas emel ini.',
  },
  {
    key: 'email_consent_subject', channel: 'email', single: true, label: 'Emel surat persetujuan: subjek', when: 'Subjek emel yang membawa pautan surat persetujuan. Nilai dalam subjek ditulis dengan huruf besar.',
    vars: [{ id: 'anak', label: 'Nama anak tajaan', sample: 'AHMAD' }], body: 'SURAT PERSETUJUAN TAJAAN {{anak}} - SYRIA CARE',
  },
  {
    key: 'email_consent_intro', channel: 'email', label: 'Emel surat persetujuan: perenggan pembuka', when: 'Perenggan sebelum butang "Semak dan tandatangan".',
    vars: [sponsor, { id: 'anak', label: 'Nama anak tajaan', sample: 'Ahmad' }],
    body: 'Terima kasih kerana menaja {{anak}}. Sila semak profil anak dan syarat tajaan, kemudian tandatangani surat persetujuan secara digital. Ia mengambil masa kurang dari dua minit dan boleh dibuat di telefon.',
  },
  {
    key: 'email_receipt_subject', channel: 'email', single: true, label: 'Emel resit: subjek', when: 'Subjek emel resit bayaran. Nilai dalam subjek ditulis dengan huruf besar.',
    vars: [{ id: 'resit', label: 'No. resit', sample: 'SC-0001' }], body: 'RESIT BAYARAN {{resit}} - SYRIA CARE',
  },
  {
    key: 'email_receipt_intro', channel: 'email', label: 'Emel resit: perenggan pembuka', when: 'Perenggan sebelum butiran resit.',
    vars: [sponsor], body: 'Syria Care telah menerima sumbangan tajaan tuan/puan. Jazakallahu khairan atas kebaikan ini.',
  },
];

export const MAX_BODY = 1500;
export const defOf = (key: string) => MESSAGE_DEFS.find(d => d.key === key);

/** Replaces {{name}} with the value, or nothing when the name is unknown. */
export const fill = (body: string, vars: Record<string, string>) => body.replace(/\{\{(\w+)\}\}/g, (_m, id: string) => vars[id] ?? '');

/** '' when the wording is acceptable, otherwise the reason (in Malay). Used by the screen, and again by the database. */
export function validateBody(key: string, body: string): string {
  const def = defOf(key);
  if (!def) return 'Mesej tidak dikenali.';
  const text = String(body ?? '');
  if (text.trim().length < 10) return 'Mesej terlalu pendek.';
  if (text.length > MAX_BODY) return `Mesej terlalu panjang (maksimum ${MAX_BODY} aksara).`;
  if (def.single && /[\r\n]/.test(text)) return 'Subjek mesti satu baris sahaja.';
  const used = [...text.matchAll(/\{\{([^}]*)\}\}/g)].map(m => m[1]);
  const allowed = new Set(def.vars.map(v => v.id));
  const unknown = used.find(u => !allowed.has(u));
  if (unknown !== undefined) return `Tempat letak {{${unknown}}} tidak dikenali.`;
  const missing = def.vars.find(v => v.required && !used.includes(v.id));
  if (missing) return `Mesej mesti mengandungi {{${missing.id}}} (${missing.label}).`;
  return '';
}

/** The wording to send: the admin's override if it is valid, else the default. */
export const bodyFor = (key: string, overrides: Record<string, string> = {}) => {
  const o = overrides[key];
  return o && !validateBody(key, o) ? o : (defOf(key)?.body ?? '');
};

// deno-lint-ignore no-explicit-any
export async function loadOverrides(admin: any): Promise<Record<string, string>> {
  const { data } = await admin.from('message_templates').select('key, body');
  return Object.fromEntries((data ?? []).map((r: { key: string; body: string }) => [r.key, r.body]));
}
