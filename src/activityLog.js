// Activity log (audit trail): turns raw audit_events rows into readable Malay sentences, and builds the query bounds.

export const CATEGORIES = [
  { id: 'payment', label: 'Bayaran' },
  { id: 'orphan', label: 'Anak yatim' },
  { id: 'sponsor', label: 'Penaja' },
  { id: 'sponsorship', label: 'Tajaan' },
  { id: 'consent', label: 'Surat persetujuan' },
  { id: 'receipt', label: 'Resit' },
  { id: 'renewal', label: 'Sambung tajaan' },
  { id: 'pay', label: 'Pautan bayaran' },
  { id: 'report', label: 'Laporan perkembangan' },
  { id: 'reminder', label: 'Peringatan' },
  { id: 'ngo', label: 'Rakan NGO' },
  { id: 'staff', label: 'Staf' },
  { id: 'debit', label: 'Potongan bulanan' },
  { id: 'note', label: 'Nota penaja' },
  { id: 'followup', label: 'Susulan' },
  { id: 'message_template', label: 'Ayat notifikasi' },
  { id: 'auth', label: 'Log masuk' },
];

const ACTIONS = {
  'payment.create': 'Merekod bayaran',
  'payment.proof': 'Melampirkan bukti bayaran',
  'orphan.create': 'Mendaftar anak yatim',
  'orphan.update': 'Mengemas kini profil anak',
  'orphan.import': 'Mengimport anak yatim (CSV)',
  'sponsor.create': 'Mendaftar penaja',
  'sponsor.update': 'Mengemas kini penaja',
  'sponsor.delete': 'Memadam penaja',
  'sponsor.disable': 'Menyahaktifkan penaja',
  'sponsor.enable': 'Mengaktifkan semula penaja',
  'sponsor.portal_invited': 'Menjemput penaja ke portal',
  'sponsor.portal_resent': 'Menghantar semula jemputan penaja',
  'sponsor.portal_revoked': 'Menyahaktifkan akses portal penaja',
  'sponsorship.assigned': 'Memadankan penaja dengan anak',
  'sponsorship.transferred': 'Memindahkan tajaan kepada penaja lain',
  'sponsorship.renewed': 'Memperbaharui tajaan',
  'sponsorship.ended': 'Menghentikan tajaan',
  'consent.link': 'Menjana pautan tandatangan',
  'consent.revoke': 'Membatalkan pautan tandatangan',
  'consent.signed': 'Menandatangani persetujuan',
  'pay.link': 'Menghantar pautan bayaran dalam talian',
  'payment.online': 'Penaja membayar dalam talian (Bayarcash)',
  'payment.online_review': 'Bayaran dalam talian perlu disemak',
  'renewal.link': 'Menghantar pautan jawapan sambung tajaan',
  'renewal.agreed': 'Penaja bersetuju menyambung tajaan',
  'renewal.declined': 'Penaja tidak menyambung tajaan',
  'renewal.handled': 'Menguruskan jawapan sambung tajaan',
  'consent.emailed': 'Menghantar pautan tandatangan melalui emel',
  'receipt.emailed': 'Menghantar resit melalui emel',
  'consent.whatsapped': 'Menghantar pautan tandatangan melalui WhatsApp',
  'receipt.whatsapped': 'Menghantar resit melalui WhatsApp',
  'paylink.whatsapped': 'Menghantar pautan bayaran melalui WhatsApp',
  'message_template.saved': 'Mengubah ayat notifikasi',
  'message_template.reset': 'Mengembalikan ayat notifikasi kepada asal',
  'report.create': 'Menulis laporan perkembangan',
  'reminder.sent': 'Menghantar peringatan bayaran',
  'ngo.create': 'Menambah rakan NGO',
  'ngo.update': 'Mengemas kini rakan NGO',
  'ngo.delete': 'Memadam rakan NGO',
  'staff.invited': 'Menjemput staf',
  'staff.invite_resent': 'Menghantar semula jemputan staf',
  'staff.password_reset_sent': 'Menghantar pautan set semula kata laluan',
  'staff.update': 'Mengemas kini akses staf',
  'staff.removed': 'Memadam staf',
  'debit.mandate': 'Status mandat potongan bulanan berubah',
  'debit.failed': 'Potongan bulanan gagal',
  'note.create': 'Menulis nota penaja',
  'followup.done': 'Menyelesaikan susulan',
  'followup.reopen': 'Membuka semula susulan',
  'auth.otp_verified': 'Mengesahkan log masuk dengan kod emel',
  'auth.password_reset_requested': 'Meminta set semula kata laluan',
};

const ROLE_LABELS = { admin: 'Admin Utama', staff: 'Admin', viewer: 'Pemerhati' };

export const categoryOf = action => String(action || '').split('.')[0];
export const actionLabel = action => ACTIONS[action] || String(action || 'Tindakan');

/** Short description of what the details hold (codes and amounts only, never personal data). */
export function detailText(action, details) {
  const d = details && typeof details === 'object' ? details : {};
  const parts = [];
  if (d.orphan) parts.push(`anak ${d.orphan}`);
  if (d.code) parts.push(`kod ${d.code}`);
  if (d.month) parts.push(`bulan ${d.month}`);
  if (d.amount != null) parts.push(`RM ${Number(d.amount).toLocaleString('ms-MY')}`);
  if (d.count != null) parts.push(`${d.count} rekod`);
  if (d.photos != null) parts.push(`${d.photos} gambar`);
  if (d.proof) parts.push('dengan bukti');
  if (d.role) parts.push(`peranan ${ROLE_LABELS[d.role] || d.role}`);
  if (typeof d.active === 'boolean' && action === 'staff.update') parts.push(d.active ? 'akaun aktif' : 'akaun dinyahaktifkan');
  if (d.channel) parts.push(`melalui ${({ email_api: 'emel (sistem)', whatsapp_api: 'WhatsApp (API)', whatsapp_murpati: 'WhatsApp (sistem)' })[d.channel] || d.channel}`);
  return parts.join(', ');
}

/** One audit row -> what the page shows. `actors` maps user id -> name. */
export function describeEvent(event, actors = new Map()) {
  // A signature is made by the sponsor from the signing link, so there is no staff login behind it.
  const actor = event.actor ? actors.get(event.actor) || 'Pengguna lain' : event.action === 'consent.signed' ? 'Penaja' : 'Tanpa log masuk';
  return {
    id: event.id,
    at: event.at,
    actor,
    title: actionLabel(event.action),
    detail: detailText(event.action, event.details),
    category: categoryOf(event.action),
    target: event.row_id || '',
  };
}

/** Time in Malaysia: '25 Nov 2026, 3:40 PM'. */
export function formatEventTime(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('ms-MY', { timeZone: 'Asia/Kuala_Lumpur', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

const nextDay = date => { const [y, m, d] = date.split('-').map(Number); const n = new Date(Date.UTC(y, m - 1, d + 1)); return n.toISOString().slice(0, 10); };

/** { from, to } as timestamps in Malaysia time (+08:00): `to` is the start of the day after the last day, to be used with "less than". */
export function boundsFor(range) {
  if (!range) return { from: null, to: null };
  return {
    from: range.from ? `${range.from}T00:00:00+08:00` : null,
    to: range.to ? `${nextDay(range.to)}T00:00:00+08:00` : null,
  };
}
