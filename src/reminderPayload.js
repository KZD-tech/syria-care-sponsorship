// Reminders as data for the WhatsApp Business API.
// A business may only START a WhatsApp conversation with a pre-approved template, and a template variable cannot contain line breaks,
// so the long free-text message used for manual sending cannot be reused: each reminder is sent as one of the templates below.
import { TODAY } from './domain';
import { sponsorReminderMessage, monthEnd } from './reminders';

const MONTHS_MS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const longDate = d => (d ? `${Number(d.slice(8, 10))} ${MONTHS_MS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : '');
const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
const names = list => list.map(r => r.orphan.name).join(', ');
const clean = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 200); // no line breaks, at most 200 characters

/** The templates to submit to Meta for approval (language: Bahasa Melayu, category: Utility). {{n}} are the variables, in order. */
export const REMINDER_TEMPLATES = {
  payment_reminder: {
    params: ['Nama penaja', 'Bulan dan tahun', 'Nama anak tajaan', 'Jumlah'],
    body: 'Assalamualaikum {{1}},\n\nPeringatan mesra untuk sumbangan tajaan bulan {{2}}:\n\nAnak tajaan: {{3}}\nJumlah: {{4}}\n\nJika sudah membuat bayaran, sila kongsikan bukti bayaran.\n\nTerima kasih atas sokongan anda.\nSyria Care',
  },
  contract_renewal: {
    params: ['Nama penaja', 'Nama anak tajaan', 'Tarikh tamat'],
    body: 'Assalamualaikum {{1}},\n\nTempoh tajaan {{2}} akan tamat pada {{3}}.\n\nAdakah tuan/puan bersetuju untuk menyambung tajaan dengan kontrak baharu?\nSila balas SETUJU atau TIDAK.\n\nSyria Care',
  },
  autodebit_renewal: {
    params: ['Nama penaja', 'Nama anak tajaan', 'Tarikh tamat'],
    body: 'Assalamualaikum {{1}},\n\nTajaan {{2}} dibayar melalui potongan automatik dan tamat pada {{3}}.\n\nBagi memastikan tiada potongan dibuat selepas tempoh tajaan tamat, sila balas SETUJU jika ingin menyambung atau TIDAK jika tidak menyambung.\n\nSyria Care',
  },
};

/** The messages to send to one sponsor: [{ template, params, text }]. `text` is the same wording, for the log and for a preview. */
export function reminderMessages(group, today = TODAY) {
  const when = group.month || today.slice(0, 7);
  const month = `${MONTHS_MS[Number(when.slice(5, 7)) - 1]} ${when.slice(0, 4)}`;
  const sponsor = clean(group.sponsor.name);
  const unpaid = group.items.filter(r => r.payment === 'due' || r.payment === 'overdue');
  const upcoming = group.items.filter(r => r.expiry);
  const out = [];
  if (unpaid.length) {
    out.push({ template: 'payment_reminder', params: [sponsor, month, clean(names(unpaid)), rm(unpaid.reduce((s, r) => s + Number(r.amount || 0), 0))] });
  }
  const auto = upcoming.filter(r => r.autoDebit);
  const manual = upcoming.filter(r => !r.autoDebit);
  const earliest = list => list.map(r => r.orphan.endDate).filter(Boolean).sort()[0];
  if (manual.length) out.push({ template: 'contract_renewal', params: [sponsor, clean(names(manual)), longDate(monthEnd(earliest(manual)))] });
  if (auto.length) out.push({ template: 'autodebit_renewal', params: [sponsor, clean(names(auto)), longDate(monthEnd(earliest(auto)))] });
  const text = sponsorReminderMessage(group, today);
  return out.map(m => ({ ...m, params: m.params.map(clean), text }));
}
