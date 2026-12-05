// One chronological view of everything that happened with a sponsor: payments, sponsorship changes, reminders, consents, notes and account events.
import { actionLabel, detailText } from './activityLog';
import { kindLabel } from './sponsorNotes';
import { reasonLabel } from './sponsorshipEnd';

export const TIMELINE_FILTERS = [
  { id: 'all', label: 'Semua' },
  { id: 'payment', label: 'Bayaran' },
  { id: 'reminder', label: 'Peringatan' },
  { id: 'sponsorship', label: 'Tajaan' },
  { id: 'consent', label: 'Persetujuan' },
  { id: 'renewal', label: 'Sambung tajaan' },
  { id: 'note', label: 'Catatan' },
  { id: 'account', label: 'Akaun' },
];

const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
const stamp = value => { const v = String(value || ''); return v.length === 10 ? `${v}T12:00:00` : v; }; // a date without a time sorts at midday
const short = (text, n = 140) => (String(text).length > n ? `${String(text).slice(0, n - 1)}…` : String(text));
const CHANNELS = { whatsapp: 'WhatsApp', whatsapp_api: 'WhatsApp (API)', whatsapp_murpati: 'WhatsApp (sistem)', email: 'emel', email_api: 'emel (sistem)', phone: 'telefon' };
const ACCOUNT_ACTIONS = new Set(['consent.emailed', 'receipt.emailed', 'consent.whatsapped', 'receipt.whatsapped', 'paylink.whatsapped', 'sponsor.create', 'sponsor.update', 'sponsor.disable', 'sponsor.enable', 'sponsor.portal_invited', 'sponsor.portal_resent', 'sponsor.portal_revoked']);

/** events: audit rows about this sponsor ({ id, at, action, details }); `actors` maps user id -> name. */
export function buildTimeline({ sponsor, orphans = [], payments = [], notes = [], renewals = [], events = [], actors = new Map() }) {
  const out = [];
  const mine = payments.filter(p => p.sponsorId === sponsor.id && !p.prepaid);
  mine.forEach(p => out.push({ id: `pay-${p.id}`, at: stamp(p.paidAt), kind: 'payment', title: `Bayaran ${rm(p.amount)} untuk ${p.month}`, detail: [p.orphanName, p.reference && `rujukan ${p.reference}`, p.proofPath && 'ada bukti bayaran'].filter(Boolean).join(' · ') }));

  orphans.forEach(o => {
    (o.history || []).filter(h => h.sponsorId === sponsor.id).forEach(h => {
      const title = h.action === 'removed' ? `Tajaan ${o.name} dihentikan` : h.action === 'renewed' ? `Tajaan ${o.name} diperbaharui` : `Ditetapkan menaja ${o.name}`;
      const detail = h.action === 'removed' ? [h.reason && reasonLabel(h.reason), h.effectiveDate && `berkuat kuasa ${h.effectiveDate}`].filter(Boolean).join(' · ') : [h.startDate && `mula ${h.startDate}`, h.endDate && `tamat ${h.endDate}`].filter(Boolean).join(' · ');
      out.push({ id: `his-${h.id}`, at: stamp(h.date), kind: 'sponsorship', title, detail });
    });
    (o.consents || []).filter(c => c.sponsorId === sponsor.id).forEach(c => {
      out.push({ id: `con-${c.requestId}`, at: stamp(c.createdAt), kind: 'consent', title: `Pautan tandatangan dijana untuk ${o.name}`, detail: c.status === 'revoked' ? 'kemudian dibatalkan' : '' });
      if (c.signedAt) out.push({ id: `sig-${c.requestId}`, at: stamp(c.signedAt), kind: 'consent', title: `Persetujuan untuk ${o.name} ditandatangani`, detail: c.signerName ? `oleh ${c.signerName}` : '' });
    });
  });

  renewals.filter(r => r.sponsorId === sponsor.id && r.status !== 'revoked').forEach(r => {
    const names = r.children.map(c => c.name).join(', ');
    out.push({ id: `ren-${r.id}`, at: stamp(r.createdAt), kind: 'renewal', title: 'Pautan jawapan sambung tajaan dijana', detail: names });
    if (r.respondedAt) out.push({ id: `ren-a-${r.id}`, at: stamp(r.respondedAt), kind: 'renewal', title: r.status === 'agreed' ? 'Penaja bersetuju menyambung tajaan' : 'Penaja tidak menyambung tajaan', detail: [names, r.note && `catatan: ${short(r.note, 80)}`].filter(Boolean).join(' · ') });
    if (r.handledAt) out.push({ id: `ren-h-${r.id}`, at: stamp(r.handledAt), kind: 'renewal', title: r.status === 'agreed' ? 'Tajaan dilanjutkan' : 'Jawapan diuruskan', detail: r.handledName ? `oleh ${r.handledName}` : '' });
  });

  notes.filter(n => n.sponsorId === sponsor.id).forEach(n => out.push({ id: `note-${n.id}`, at: stamp(n.createdAt), kind: 'note', title: `${kindLabel(n.kind)}: ${short(n.body)}`, detail: [n.authorName && `oleh ${n.authorName}`, n.followUpOn && `susulan ${n.followUpOn}${n.doneAt ? ' (selesai)' : ''}`].filter(Boolean).join(' · ') }));

  events.forEach(e => {
    const d = e.details || {};
    if (e.action === 'reminder.sent') {
      out.push({ id: `rem-${e.id}`, at: stamp(e.at), kind: 'reminder', title: `Peringatan dihantar${d.channel ? ` melalui ${CHANNELS[d.channel] || d.channel}` : ''}`, detail: [d.by && `oleh ${d.by}`, d.bulk && 'pukal', d.orphans?.length && `${d.orphans.length} anak`].filter(Boolean).join(' · ') });
    } else if (ACCOUNT_ACTIONS.has(e.action)) {
      out.push({ id: `evt-${e.id}`, at: stamp(e.at), kind: 'account', title: actionLabel(e.action), detail: [e.actor && actors.get(e.actor) && `oleh ${actors.get(e.actor)}`, detailText(e.action, d)].filter(Boolean).join(' · ') });
    }
  });
  return out.filter(e => e.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

export const filterTimeline = (items, filter) => (filter === 'all' || !filter ? items : items.filter(e => e.kind === filter));
