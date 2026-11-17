// Loads the workspace from Supabase and maps rows to the shapes the UI already uses.
// Row Level Security decides what each signed-in user can read.
import { supabase } from './supabase';
import { TODAY, addMonths } from './domain';

export const LEDGER_MONTHS = [
  'JAN (2025)', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JULAI', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
  'Jan-26', 'Feb-26', 'Mac-26', 'Apr-26', 'Mei-26', 'Jun-26', 'Julai-26', 'Ogos-26', 'Sep-26', 'Okt-26', 'Nov-26', 'Dis-26',
  'Jan-27', 'Feb-27', 'Mac-27', 'Apr-27', 'Mei-27', 'Jun-27', 'Julai-27', 'Ogos-27', 'Sep-27', 'Okt-27', 'Nov-27', 'Dis-27',
];
const MONTH_NAMES = ['JANUARI', 'FEBRUARI', 'MAC', 'APRIL', 'MEI', 'JUN', 'JULAI', 'OGOS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DISEMBER'];
const STAFF_ROLE_MAP = { admin: 'super_admin', staff: 'admin', viewer: 'viewer' };
const PAGE = 1000;

async function fetchAll(table, columns, order) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select(columns).order(order).range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

const statusFromDb = value => {
  const key = String(value ?? '').toUpperCase();
  if (!key) return 'active';
  if (key.includes('TABUNG')) return 'tabung_yatim';
  return key.includes('ACTIVE') ? 'active' : 'inactive';
};

export function mapSponsor(row) {
  return { id: row.id, name: row.name, email: row.email || '', phone: row.phone || '', address: row.address || '', type: 'Individu', monthly: 300 };
}

export function mapOrphan(row, sponsorsById, ledgerRows = []) {
  const sponsor = row.sponsor_id ? sponsorsById.get(row.sponsor_id) : null;
  const gender = row.gender === 'FEMALE' ? 'Perempuan' : 'Lelaki';
  const ledger = {};
  let lastPaid = '';
  const amounts = [];
  ledgerRows.forEach(({ month, amount }) => {
    const [y, m] = month.split('-').map(Number);
    const label = LEDGER_MONTHS[(y - 2025) * 12 + (m - 1)];
    const value = Number(amount);
    if (!label || !(value > 0)) return;
    ledger[label] = value;
    amounts.push(value);
    if (month.slice(0, 7) <= TODAY.slice(0, 7) && month.slice(0, 7) > lastPaid.slice(0, 7)) lastPaid = month.slice(0, 7) + '-01';
  });
  const endDate = row.contract_end_month && row.contract_end_year
    ? `${row.contract_end_year}-${String(row.contract_end_month).padStart(2, '0')}-28` : '';
  const durationMonths = row.payment_mode === '6 MONTHS' ? 6 : 12;
  const startDate = endDate && sponsor ? `${addMonths(endDate, -durationMonths).slice(0, 8)}01` : '';
  const initials = (row.name || row.code_no).slice(0, 2).toUpperCase();
  return {
    id: row.code_no, dbId: row.id, name: row.name, arabicName: row.arabic_name || '', photoId: row.photo_ref || row.code_no,
    status: statusFromDb(row.status), ngo: row.ngo || '', scCode: row.sc_code || '', gender,
    yearOfBirth: row.year_of_birth || '', age: row.year_of_birth ? Number(TODAY.slice(0, 4)) - row.year_of_birth : '',
    fatherName: row.father_name || '', motherName: row.mother_name || '', location: row.location || '',
    ...(sponsor ? { sponsorId: sponsor.id } : {}),
    sponsorName: sponsor?.name || '', sponsorTel: sponsor?.phone || '', sponsorEmail: sponsor?.email || '', sponsorAddress: sponsor?.address || '',
    typeOfPayment: row.payment_type || '', modeOfPayment: row.payment_mode || '', toSend: row.to_send || '',
    notes: row.notes || '', endOfContract: row.contract_end_month ? MONTH_NAMES[row.contract_end_month - 1] : '', contractYear: row.contract_end_year || '',
    endDate, startDate, durationMonths, lastPaymentDate: lastPaid, ledger,
    photo: initials, color: gender === 'Perempuan' ? '#fce7f3' : '#dbeafe', school: row.location || '', guardian: row.mother_name || row.father_name || '',
    update: '', monthlyAmount: amounts.length ? Math.min(...amounts) : 300,
  };
}

/** Resolve who the signed-in user is: active staff, a linked sponsor, or neither. */
async function resolveIdentity(session) {
  const uid = session.user.id;
  const { data: staff, error } = await supabase.from('staff_profiles').select('user_id, full_name, role, active').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(`staff_profiles: ${error.message}`);
  if (staff?.active) return { id: uid, name: staff.full_name, email: session.user.email, role: STAFF_ROLE_MAP[staff.role] || 'viewer', staffRole: staff.role };
  const { data: sponsor, error: sErr } = await supabase.from('sponsors').select('id, name').eq('user_id', uid).maybeSingle();
  if (sErr) throw new Error(`sponsors: ${sErr.message}`);
  if (sponsor) return { id: uid, name: sponsor.name, email: session.user.email, role: 'sponsor', sponsorId: sponsor.id };
  return null;
}

export async function loadWorkspace(session) {
  const user = await resolveIdentity(session);
  if (!user) return { user: null };
  const [sponsorRows, orphanRows, paymentRows, staffRows] = await Promise.all([
    fetchAll('sponsors', 'id, name, phone, email, address', 'name'),
    fetchAll('orphans', '*', 'code_no'),
    fetchAll('monthly_payments', 'orphan_id, month, amount', 'month'),
    user.staffRole === 'admin' ? fetchAll('staff_profiles', 'user_id, full_name, role, active', 'full_name') : Promise.resolve([]),
  ]);
  const sponsors = sponsorRows.map(mapSponsor);
  const sponsorsById = new Map(sponsors.map(s => [s.id, s]));
  const ledgerByOrphan = new Map();
  paymentRows.forEach(p => { (ledgerByOrphan.get(p.orphan_id) || ledgerByOrphan.set(p.orphan_id, []).get(p.orphan_id)).push(p); });
  const orphans = orphanRows.map(row => mapOrphan(row, sponsorsById, ledgerByOrphan.get(row.id)));
  const byDbId = new Map(orphans.map(o => [o.dbId, o]));
  const payments = paymentRows.filter(p => Number(p.amount) > 0 && byDbId.has(p.orphan_id)).map(p => {
    const o = byDbId.get(p.orphan_id);
    return { id: `DB-${o.id}-${p.month.slice(0, 7)}`, orphanId: o.id, orphanName: o.name, sponsorId: o.sponsorId ?? null, sponsorName: o.sponsorName,
      month: p.month.slice(0, 7), amount: Number(p.amount), paidAt: p.month, reference: '', method: 'Pindahan Bank', actor: 'Import', createdAt: p.month };
  });
  const staff = staffRows.length
    ? staffRows.map(s => ({ id: s.user_id, name: s.full_name, email: '', role: STAFF_ROLE_MAP[s.role] || 'viewer', active: s.active }))
    : user.role === 'sponsor' ? [] : [{ id: user.id, name: user.name, email: user.email, role: user.role, active: true }];
  return { user, orphans, sponsors, payments, staff };
}
