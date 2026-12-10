// Loads the workspace from Supabase and maps rows to the shapes the UI already uses.
// Row Level Security decides what each signed-in user can read.
import { malayMessage } from './malayError';
import { supabase } from './supabase';
import { TODAY, addMonths } from './domain';
import { attachConsents } from './consent';
import { canonicalMode } from './orphanFilters';
import { mapNote } from './sponsorNotes';
import { mapRenewal } from './renewal';

export const LEDGER_MONTHS = [
  'JAN (2025)', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JULAI', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  'Jan-26', 'Feb-26', 'Mac-26', 'Apr-26', 'Mei-26', 'Jun-26', 'Julai-26', 'Ogos-26', 'Sep-26', 'Okt-26', 'Nov-26', 'Dis-26',
  'Jan-27', 'Feb-27', 'Mac-27', 'Apr-27', 'Mei-27', 'Jun-27', 'Julai-27', 'Ogos-27', 'Sep-27', 'Okt-27', 'Nov-27', 'Dis-27',
];
const MONTH_NAMES = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];
const STAFF_ROLE_MAP = { admin: 'super_admin', staff: 'admin', viewer: 'viewer' };
const PAGE = 1000;

// First page also returns the total row count; remaining pages are fetched in parallel.
async function fetchAll(table, columns, order) {
  const page = (from, options) => supabase.from(table).select(columns, options).order(order).range(from, from + PAGE - 1);
  const first = await page(0, { count: 'exact' });
  if (first.error) throw new Error(`${table}: ${malayMessage(first.error)}`);
  const pages = Math.ceil((first.count ?? first.data.length) / PAGE);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => page((i + 1) * PAGE)));
  const rows = [...first.data];
  rest.forEach(result => {
    if (result.error) throw new Error(`${table}: ${malayMessage(result.error)}`);
    rows.push(...result.data);
  });
  return rows;
}

const statusFromDb = value => {
  const key = String(value ?? '').toUpperCase();
  if (!key) return 'active';
  if (key.includes('TABUNG')) return 'tabung_yatim';
  return key.includes('ACTIVE') ? 'active' : 'inactive';
};

export function mapSponsor(row) {
  return { id: row.id, name: row.name, email: row.email || '', phone: row.phone || '', address: row.address || '', type: row.sponsor_type === 'group' ? 'Berkumpulan' : 'Individu', monthly: Number(row.monthly_amount) || 300, active: !row.status || row.status === 'active' };
}

const ym = (year, month) => `${year}-${String(month).padStart(2, '0')}`;

/** 'YYYY-MM' -> ledger label used across the UI ('JAN (2025)', 'Feb-26', ...); '' outside 2025-2027. */
export function ledgerLabel(month) {
  const [y, m] = String(month).split('-').map(Number);
  return LEDGER_MONTHS[(y - 2025) * 12 + (m - 1)] || '';
}

const HISTORY_ACTION = { assigned: 'assigned', transferred: 'assigned', renewed: 'renewed', ended: 'removed' };

/** sponsorship_history row -> entry shape used by the History component. */
export function mapHistory(row, orphan, sponsorsById) {
  const sponsor = sponsorsById.get(row.sponsor_id);
  const removed = row.action === 'ended';
  // An 'ended' row keeps the sponsor who stopped (sponsor_id), so the timeline and that sponsor's profile can show it.
  const common = { id: row.id, orphanId: orphan.id, orphanName: orphan.name, sponsorId: row.sponsor_id, sponsorName: sponsor?.name || 'Penaja', action: HISTORY_ACTION[row.action] || 'assigned',
    actor: 'Staf Syria Care', date: String(row.created_at || '').slice(0, 10), notes: row.notes || '' };
  return removed
    ? { ...common, startDate: orphan.startDate, endDate: row.original_end || '', durationMonths: orphan.durationMonths, reason: row.end_reason || '', effectiveDate: row.effective_date || '', originalEnd: row.original_end || '' }
    : { ...common, startDate: orphan.startDate, endDate: orphan.endDate, durationMonths: orphan.durationMonths };
}

/** ledgerRows: payments of this child as { year, month (1-12), amount, status }. */
/**
 * Masterlist ledger cells are prepaid balances, not money received: a sponsor who pays RM1,800 for six months shows
 * 1800, 1500, 1200, 900, 600, 300 in consecutive months, and 0 marks an unpaid month. Money is received only when a cell
 * rises above the previous month's balance minus the monthly rate. Rows recorded in the app are real payments.
 * rows: one child's payments for one sponsor. Returns each row with { balance, received }.
 */
export function interpretLedger(rows, rate) {
  let prevIndex = null;
  let prevBalance = 0;
  return [...rows].sort((a, b) => a.year - b.year || a.month - b.month).map(row => {
    const index = row.year * 12 + row.month - 1;
    const raw = row.status === 'cancelled' ? 0 : Number(row.amount) || 0;
    const expected = prevIndex !== null && index === prevIndex + 1 ? Math.max(0, prevBalance - rate) : 0;
    const imported = !row.payment_date && String(row.legacy_reference || '').startsWith('ORPHANAID');
    const received = imported ? (raw > expected ? raw - expected : 0) : raw;
    prevIndex = index;
    prevBalance = raw;
    return { ...row, balance: raw, received };
  });
}

/** Monthly rate for a child: the stored amount, else the smallest positive cell, else RM300. */
function ledgerRate(orphanRow, rows) {
  const positives = rows.map(r => Number(r.amount)).filter(v => v > 0);
  return Number(orphanRow?.monthly_amount) || (positives.length ? Math.min(...positives) : 300);
}

/** development_reports row -> report shown in the child's development history (newest first). */
export function mapReport(row) {
  return { id: row.id, title: row.title || 'Laporan perkembangan', content: row.content || '', photos: Array.isArray(row.photos) ? row.photos.filter(Boolean) : [],
    date: String(row.report_date || row.created_at || '').slice(0, 10), createdAt: row.created_at || '' };
}

export function mapNgo(row) {
  return { id: row.id, code: row.code, name: row.name, fullName: row.full_name || '', country: row.country || '', area: row.area || '', contactPerson: row.contact_person || '', phone: row.phone || '', email: row.email || '', notes: row.notes || '', active: row.active !== false };
}

export function mapOrphan(row, sponsorsById, ledgerRows = [], ngosById = new Map()) {
  const ngo = row.ngo_id ? ngosById.get(row.ngo_id) : null;
  const sponsor = row.sponsor_id ? sponsorsById.get(row.sponsor_id) : null;
  const gender = /^(F|P)/i.test(row.gender || '') ? 'Perempuan' : 'Lelaki';
  const ledger = {};
  const received = {};
  const amounts = [];
  let lastPaid = '';
  [...ledgerRows].sort((a, b) => a.year - b.year || a.month - b.month).forEach(({ year, month, amount, status, received: money }) => {
    const label = LEDGER_MONTHS[(year - 2025) * 12 + (month - 1)];
    const value = Number(amount);
    if (!label || !(value > 0) || status === 'cancelled') return;
    ledger[label] = value;
    received[label] = money ?? value;
    amounts.push(value);
    const key = ym(year, month);
    if (key <= TODAY.slice(0, 7) && key > lastPaid.slice(0, 7)) lastPaid = `${key}-01`;
  });
  const endDate = row.sponsorship_end ? String(row.sponsorship_end).slice(0, 10) : '';
  const mode = canonicalMode(row.payment_mode);
  const durationMonths = mode === '6 MONTHS' ? 6 : 12;
  const startDate = row.sponsorship_start ? String(row.sponsorship_start).slice(0, 10)
    : endDate && sponsor ? `${addMonths(endDate, -durationMonths).slice(0, 8)}01` : '';
  const source = String(row.source_status || '').toUpperCase();
  const status = source.includes('TABUNG') ? 'tabung_yatim' : row.status === 'active' ? 'active' : 'inactive';
  const code = row.external_id || row.id;
  const initials = String(row.name || code).slice(0, 2).toUpperCase();
  const endMonth = endDate ? Number(endDate.slice(5, 7)) : 0;
  return {
    id: code, dbId: row.id, name: row.name, arabicName: row.arabic_name || '', photoId: row.photo_id || code,
    status, ngo: ngo?.name || row.ngo || '', ngoId: row.ngo_id || null, ngoCode: ngo?.code || '', scCode: row.sc_code || '', gender,
    yearOfBirth: row.year_of_birth || '', age: row.year_of_birth ? Number(TODAY.slice(0, 4)) - row.year_of_birth : row.age || '',
    fatherName: row.father_name || '', motherName: row.mother_name || '', location: row.location || '',
    ...(sponsor ? { sponsorId: sponsor.id } : {}),
    sponsorName: sponsor?.name || '', sponsorTel: sponsor?.phone || '', sponsorEmail: sponsor?.email || '', sponsorAddress: sponsor?.address || '',
    typeOfPayment: row.payment_type || '', modeOfPayment: mode, toSend: row.documents_to_send || '',
    notes: row.import_notes || '', endOfContract: endMonth ? MONTH_NAMES[endMonth - 1] : '', contractYear: endDate ? Number(endDate.slice(0, 4)) : '',
    endDate, startDate, durationMonths, lastPaymentDate: lastPaid, ledger, received,
    image: row.photo_url || null,
    photo: initials, color: gender === 'Perempuan' ? '#fce7f3' : '#dbeafe', school: row.school || '', guardian: row.mother_name || row.father_name || '',
    update: '', monthlyAmount: Number(row.monthly_amount) || (amounts.length ? Math.min(...amounts) : 300),
  };
}

/** Resolve who the signed-in user is: active staff, a linked sponsor, or neither. */
const ORPHAN_COLUMNS = 'id, external_id, name, arabic_name, photo_id, photo_url, status, source_status, ngo, ngo_id, sc_code, gender, year_of_birth, age, father_name, mother_name, location, school, sponsor_id, payment_type, payment_mode, documents_to_send, import_notes, sponsorship_start, sponsorship_end, monthly_amount';

/** Expand the compact payment_ledger() payload back into payment rows (see migration 0006). */
export function expandLedger(groups) {
  return (groups || []).flatMap(([orphanId, sponsorId, method, cells]) => (cells || []).map(cell => {
    const [index, amount, kind] = cell;
    const year = Math.floor(index / 12);
    const month = (index % 12) + 1;
    if (kind === 2) {
      return { id: cell[3], orphan_id: orphanId, sponsor_id: sponsorId, year, month, amount: Number(amount), status: 'paid',
        payment_date: cell[4], payment_method: cell[5], reference_number: cell[6], legacy_reference: 'APP' };
    }
    return { id: `${orphanId}:${sponsorId}:${index}`, orphan_id: orphanId, sponsor_id: sponsorId, year, month, amount: Number(amount),
      status: kind === 0 ? 'cancelled' : 'paid', payment_date: null, payment_method: cell[3] ?? method, reference_number: null, legacy_reference: 'ORPHANAID' };
  }));
}

async function loadLedger() {
  const { data, error } = await supabase.rpc('payment_ledger');
  if (error) throw new Error(`payments: ${malayMessage(error)}`);
  return expandLedger(data);
}

/** Who the signed-in user is, from rows RLS already returned: active staff, a linked sponsor, or neither. */
function identify(session, staffRows, sponsorRows) {
  const uid = session.user.id;
  const staff = staffRows.find(s => s.user_id === uid);
  if (staff?.active) return { id: uid, name: staff.full_name, email: session.user.email, role: STAFF_ROLE_MAP[staff.role] || 'viewer', staffRole: staff.role };
  const sponsor = sponsorRows.find(s => s.user_id === uid);
  if (sponsor) return { id: uid, name: sponsor.name, email: session.user.email, role: 'sponsor', sponsorId: sponsor.id };
  return null;
}

/** Latest WhatsApp/email reminder sent to each sponsor (from the append-only audit log). Staff only; empty for others. */
async function loadReminderLog() {
  const { data, error } = await supabase.from('audit_events').select('at, row_id, details').eq('action', 'reminder.sent').order('at', { ascending: false }).limit(2000);
  return error ? [] : data || [];
}

/** payment id -> proof path, for the payments the signed-in user may see (a sponsor only gets their own). */
async function loadProofs() {
  const { data, error } = await supabase.from('payments').select('id, proof_path').not('proof_path', 'is', null).limit(5000);
  return error ? new Map() : new Map((data || []).map(r => [r.id, r.proof_path]));
}

export function latestReminders(rows) {
  const out = {};
  rows.forEach(r => { if (r.row_id && !out[r.row_id]) out[r.row_id] = { at: r.at, channel: r.details?.channel || 'whatsapp', by: r.details?.by || '' }; });
  return out;
}

export async function loadWorkspace(session) {
  // Everything is requested at once; Row Level Security decides what each user receives (staff-only tables come back empty for sponsors).
  const [sponsorRows, orphanRows, paymentRows, staffAll, reportRows, historyRows, ngoRows, countRows, reminderRows, proofById, consentRows, renewalRows, noteRows, onlineRows] = await Promise.all([
    fetchAll('sponsors', 'id, user_id, name, phone, email, address, monthly_amount, status, sponsor_type', 'id'),
    fetchAll('orphans', ORPHAN_COLUMNS, 'id'),
    loadLedger(),
    fetchAll('staff_profiles', 'user_id, full_name, role, active', 'user_id'),
    fetchAll('development_reports', 'id, orphan_id, title, content, photos, report_date, created_at', 'id'),
    fetchAll('sponsorship_history', 'id, orphan_id, sponsor_id, previous_sponsor_id, action, notes, created_at, end_reason, effective_date, original_end', 'id'),
    fetchAll('ngos', '*', 'code'),
    fetchAll('monthly_sponsorship_counts', 'year, month, total', 'year'),
    loadReminderLog(),
    loadProofs(),
    fetchAll('consent_requests', 'id, orphan_id, sponsor_id, status, expires_at, created_at, signed_at, signer_name', 'created_at'),
    fetchAll('renewal_requests', 'id, sponsor_id, status, snapshot, expires_at, created_at, responded_at, note, handled_at, handled_name', 'created_at'),
    fetchAll('sponsor_notes', 'id, sponsor_id, kind, body, follow_up_on, follow_up_done_at, assigned_to, assigned_name, author_id, author_name, created_at', 'created_at'),
    fetchAll('online_payments', 'id, sponsor_id, order_number, amount, status, last_error, created_at, paid_at', 'created_at'),
  ]);
  const user = identify(session, staffAll, sponsorRows);
  if (!user) return { user: null };
  const staffRows = user.staffRole === 'admin' ? staffAll : [];
  const monthlyCounts = countRows.map(r => ({ month: ym(r.year, r.month), total: Number(r.total) })).sort((a, b) => a.month.localeCompare(b.month));
  const ngos = ngoRows.map(mapNgo).sort((a, b) => a.code.localeCompare(b.code, 'ms', { numeric: true }));
  const ngosById = new Map(ngos.map(n => [n.id, n]));
  const sponsors = sponsorRows.map(mapSponsor).sort((a, b) => a.name.localeCompare(b.name, 'ms'));
  const sponsorsById = new Map(sponsors.map(s => [s.id, s]));
  // Interpret each child's ledger per sponsor (balances vs money received).
  const orphanRowsById = new Map(orphanRows.map(r => [r.id, r]));
  const groups = new Map();
  paymentRows.forEach(p => { const key = `${p.orphan_id}|${p.sponsor_id}`; (groups.get(key) || groups.set(key, []).get(key)).push(p); });
  const interpreted = [...groups.values()].flatMap(rows => interpretLedger(rows, ledgerRate(orphanRowsById.get(rows[0].orphan_id), rows)));
  const ledgerByOrphan = new Map();
  interpreted.forEach(p => { (ledgerByOrphan.get(p.orphan_id) || ledgerByOrphan.set(p.orphan_id, []).get(p.orphan_id)).push(p); });
  const orphans = orphanRows.map(row => mapOrphan(row, sponsorsById, ledgerByOrphan.get(row.id), ngosById)).sort((a, b) => a.id.localeCompare(b.id, 'ms', { numeric: true }));
  attachConsents(orphans, consentRows);
  const byDbId = new Map(orphans.map(o => [o.dbId, o]));
  // Latest development report per child, and the child's sponsorship history (oldest first).
  [...reportRows].sort((a, b) => String(a.report_date || a.created_at).localeCompare(String(b.report_date || b.created_at)))
    .forEach(r => {
      const o = byDbId.get(r.orphan_id);
      if (!o) return;
      (o.reports ||= []).unshift(mapReport(r));
      if (r.content) o.update = r.content;
    });
  [...historyRows].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .forEach(h => { const o = byDbId.get(h.orphan_id); if (o) (o.history ||= []).push(mapHistory(h, o, sponsorsById)); });
  const toPayment = p => {
    const o = byDbId.get(p.orphan_id);
    const month = ym(p.year, p.month);
    return { id: p.id, orphanId: o.id, orphanName: o.name, sponsorId: p.sponsor_id ?? o.sponsorId ?? null, sponsorName: sponsorsById.get(p.sponsor_id)?.name || o.sponsorName,
      month, amount: p.received, balance: p.balance, prepaid: p.received === 0 && p.balance > 0, paidAt: p.payment_date || `${month}-01`, dateKnown: !!p.payment_date,
      reference: p.reference_number || '', method: p.payment_method || 'Pindahan Bank', actor: 'Import', createdAt: `${month}-01`, proofPath: proofById.get(p.id) || '' };
  };
  // payments: months covered (balance > 0). ledgerCells: every cell incl. unpaid zeros, for the masterlist-style grid.
  const known = interpreted.filter(p => byDbId.has(p.orphan_id));
  const payments = known.filter(p => p.balance > 0).map(toPayment);
  const ledgerCells = known.map(p => ({ orphanId: byDbId.get(p.orphan_id).id, sponsorId: p.sponsor_id, month: ym(p.year, p.month), balance: p.balance, received: p.received }));

  const staff = staffRows.length
    ? staffRows.map(s => ({ id: s.user_id, name: s.full_name, email: '', role: STAFF_ROLE_MAP[s.role] || 'viewer', active: s.active }))
    : user.role === 'sponsor' ? [] : [{ id: user.id, name: user.name, email: user.email, role: user.role, active: true }];
  return { user, orphans, sponsors, payments, ledgerCells, staff, ngos, monthlyCounts, reminderLog: latestReminders(reminderRows), notes: noteRows.map(mapNote), onlinePayments: onlineRows.map(r => ({ id: r.id, sponsorId: r.sponsor_id, order: r.order_number, amount: Number(r.amount), status: r.status, error: r.last_error || '', createdAt: r.created_at, paidAt: r.paid_at })), renewals: renewalRows.map(mapRenewal) };
}
