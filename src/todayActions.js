// "Tindakan Hari Ini": what the team should do today, gathered from data that is already loaded.
import { TODAY } from './domain';
import { buildReminderGroups } from './reminders';
import { followUpState, openFollowUps } from './sponsorNotes';
import { unhandledAnswers } from './renewal';
import { normalizePhone } from './whatsapp';

const rm = n => `RM ${Number(n || 0).toLocaleString('ms-MY')}`;
const TOP = 5;
const unpaidItems = g => g.items.filter(r => r.payment === 'due' || r.payment === 'overdue');
const actionable = g => g.items.some(r => r.payment === 'due' || r.payment === 'overdue' || r.expiry);

/**
 * Cards in the order they should be tackled. Each card: { id, title, tone, count, items: [{ sponsorId, name, detail }], more, action }.
 * `action.preset` tells the Peringatan page which filter to open; cards without a preset only link to sponsor profiles.
 */
export function buildTodayActions({ orphans = [], sponsors = [], payments = [], notes = [], renewals = [], onlinePayments = [], reminderLog = {}, me = null, today = TODAY }) {
  const month = today.slice(0, 7);
  const groups = buildReminderGroups({ orphans, sponsors, payments, month, today });
  const reminded = g => String(reminderLog[g.sponsor.id]?.at || '').slice(0, 7) === month;
  const cards = [];
  const add = (id, title, tone, list, action) => {
    if (!list.length) return;
    cards.push({ id, title, tone, count: list.length, items: list.slice(0, TOP), more: Math.max(0, list.length - TOP), action });
  };

  const due = openFollowUps(notes, today, { mine: me?.id }).filter(n => ['overdue', 'today'].includes(followUpState(n, today)));
  const nameOf = new Map(sponsors.map(s => [s.id, s.name]));
  add('followups', 'Susulan hari ini dan yang lewat', 'rose', due.map(n => ({ sponsorId: n.sponsorId, name: nameOf.get(n.sponsorId) || 'Penaja', detail: `${followUpState(n, today) === 'overdue' ? 'Lewat · ' : ''}${n.body}` })), null);

  // Answers to the renewal question that nobody has dealt with yet.
  const waiting = unhandledAnswers(renewals);
  const agreed = waiting.filter(r => r.status === 'agreed');
  const declined = waiting.filter(r => r.status === 'declined');
  add('renewal-agreed', 'Penaja bersetuju menyambung: lanjutkan tajaan', 'amber', agreed.map(r => ({ sponsorId: r.sponsorId, name: nameOf.get(r.sponsorId) || 'Penaja', detail: `${r.children.length} anak` })), null);
  add('renewal-declined', 'Penaja tidak menyambung', declined.some(r => r.children.some(c => c.auto_debit)) ? 'rose' : 'slate', declined.map(r => ({ sponsorId: r.sponsorId, name: nameOf.get(r.sponsorId) || 'Penaja', detail: r.children.some(c => c.auto_debit) ? 'hentikan potongan' : 'tutup rekod' })), null);

  // Money arrived through Bayarcash but something needs a human look (amount differs, or staff had already recorded the month).
  add('payment-review', 'Bayaran dalam talian perlu disemak', 'rose', onlinePayments.filter(p => p.status === 'review').map(p => ({ sponsorId: p.sponsorId, name: nameOf.get(p.sponsorId) || 'Penaja', detail: `${rm(p.amount)} · ${p.order}` })), null);

  add('overdue', 'Bayaran tertunggak', 'rose', groups.filter(g => g.items.some(r => r.payment === 'overdue'))
    .map(g => ({ sponsorId: g.sponsor.id, name: g.sponsor.name, detail: `${unpaidItems(g).length} anak · ${rm(g.total)}` })), { label: 'Buka peringatan', preset: { kind: 'payment', payState: 'unpaid' } });

  add('autodebit-ended', 'AutoInfaq tamat, potongan perlu dihentikan', 'rose', groups.filter(g => g.items.some(r => r.ended))
    .map(g => ({ sponsorId: g.sponsor.id, name: g.sponsor.name, detail: g.items.filter(r => r.ended).map(r => r.orphan.name).join(', ') })), { label: 'Buka peringatan', preset: { kind: 'contract', payState: 'any' } });

  add('contracts', 'Kontrak hampir tamat (60 hari)', 'amber', groups.filter(g => g.items.some(r => r.expiry && !r.ended))
    .map(g => ({ sponsorId: g.sponsor.id, name: g.sponsor.name, detail: `tamat ${g.items.filter(r => r.expiry && !r.ended).map(r => r.orphan.endDate).sort()[0]}` })), { label: 'Buka peringatan', preset: { kind: 'contract', payState: 'any' } });

  add('not-reminded', 'Belum diingatkan bulan ini', 'slate', groups.filter(g => actionable(g) && !reminded(g))
    .map(g => ({ sponsorId: g.sponsor.id, name: g.sponsor.name, detail: `${g.items.length} perkara` })), { label: 'Ingatkan', preset: { kind: 'all', payState: 'unpaid', pending: true } });

  const withChildren = new Set(orphans.filter(o => o.sponsorId && o.status !== 'tabung_yatim').map(o => o.sponsorId));
  add('no-phone', 'Tiada nombor WhatsApp yang sah', 'slate', sponsors.filter(s => s.active !== false && withChildren.has(s.id) && !normalizePhone(s.phone))
    .map(s => ({ sponsorId: s.id, name: s.name, detail: s.phone ? `nombor: ${s.phone}` : 'tiada nombor' })), null);
  return cards;
}
