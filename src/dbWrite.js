// Writes from the app to Supabase. Every write is checked by Row Level Security on the server;
// these helpers only map UI objects to table rows and turn database errors into clear messages.
import { supabase } from './supabase';

const text = value => { const t = String(value ?? '').trim(); return t || null; };
const dateOrNull = value => (/^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : null);
const numberOrNull = value => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; };
const newKey = prefix => `${prefix}:${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

const STATUS_TO_DB = { active: ['active', 'ACTIVE'], tabung_yatim: ['active', 'TABUNG YATIM'], inactive: ['inactive', 'AC/NO'] };
const ROLE_TO_DB = { super_admin: 'admin', admin: 'staff', viewer: 'viewer' };

/** Database error -> message a user can act on (Malay). */
export function friendlyError(error) {
  const code = error?.code;
  const detail = `${error?.message || ''} ${error?.details || ''}`;
  if (code === '23505') {
    if (/external_id/.test(detail)) return new Error('Kod anak yatim ini sudah digunakan.');
    if (/sponsor_id_orphan_id_month_year|legacy_reference/.test(detail)) return new Error('Bayaran untuk bulan ini sudah direkodkan.');
    if (/ngos_code/.test(detail)) return new Error('Kod NGO ini sudah digunakan.');
    if (/ngos_name/.test(detail)) return new Error('Nama NGO ini sudah digunakan.');
    if (/email/.test(detail)) return new Error('Emel ini sudah digunakan oleh penaja lain.');
    return new Error('Rekod yang sama sudah wujud.');
  }
  if (code === '23503') return new Error('NGO ini masih dipautkan kepada anak yatim dan tidak boleh dipadam.');
  if (code === '42501' || code === 'PGRST116') return new Error('Anda tiada kebenaran untuk membuat perubahan ini.');
  if (code === '23514' || code === '22P02' || code === '22007') return new Error('Sebahagian maklumat tidak sah. Semak semula borang.');
  return new Error(error?.message || 'Ralat tidak diketahui.');
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw friendlyError(error);
  return data;
}

/** Best-effort audit trail; never blocks the user's action. */
export async function audit(action, table, rowId, details = null) {
  try { await supabase.from('audit_events').insert({ action, table_name: table, row_id: rowId == null ? null : String(rowId), details }); } catch { /* ignore */ }
}

export function orphanToRow(o) {
  const [status, sourceStatus] = STATUS_TO_DB[o.status] || STATUS_TO_DB.active;
  return {
    external_id: text(o.id), name: text(o.name), arabic_name: text(o.arabicName), photo_id: text(o.photoId),
    ngo_id: o.ngoId || null, ngo: text(o.ngo)?.toUpperCase() ?? null, sc_code: text(o.scCode), gender: o.gender === 'Perempuan' ? 'Perempuan' : 'Lelaki',
    year_of_birth: numberOrNull(o.yearOfBirth), father_name: text(o.fatherName), mother_name: text(o.motherName), location: text(o.location),
    sponsor_id: o.sponsorId || null, payment_type: text(o.typeOfPayment), payment_mode: text(o.modeOfPayment), documents_to_send: text(o.toSend),
    import_notes: text(o.notes), sponsorship_start: dateOrNull(o.startDate), sponsorship_end: dateOrNull(o.endDate),
    monthly_amount: numberOrNull(o.monthlyAmount), status, source_status: sourceStatus,
  };
}

export async function saveOrphanRecord(orphan) {
  const row = orphanToRow(orphan);
  if (!row.external_id || !row.name) throw new Error('Kod dan nama anak yatim diperlukan.');
  const saved = await run(orphan.dbId
    ? supabase.from('orphans').update(row).eq('id', orphan.dbId).select('*').single()
    : supabase.from('orphans').insert(row).select('*').single());
  audit(orphan.dbId ? 'orphan.update' : 'orphan.create', 'orphans', saved.id, { code: saved.external_id });
  return saved;
}

/** CSV import: insert new codes and update existing ones. Never deletes. */
export async function upsertOrphanRecords(orphans) {
  const rows = orphans.map(orphanToRow).filter(r => r.external_id && r.name);
  const saved = [];
  for (let i = 0; i < rows.length; i += 200) {
    saved.push(...await run(supabase.from('orphans').upsert(rows.slice(i, i + 200), { onConflict: 'external_id' }).select('*')));
  }
  audit('orphan.import', 'orphans', null, { count: saved.length });
  return saved;
}

export function sponsorToRow(s) {
  return { name: text(s.name), email: text(s.email)?.toLowerCase() ?? null, phone: text(s.phone), address: text(s.address), monthly_amount: numberOrNull(s.monthly) };
}

export async function saveSponsorRecord(sponsor) {
  const row = sponsorToRow(sponsor);
  if (!row.name) throw new Error('Nama penaja diperlukan.');
  const saved = await run(sponsor.id
    ? supabase.from('sponsors').update(row).eq('id', sponsor.id).select('id, name, phone, email, address, monthly_amount').single()
    : supabase.from('sponsors').insert({ ...row, external_key: newKey('app') }).select('id, name, phone, email, address, monthly_amount').single());
  audit(sponsor.id ? 'sponsor.update' : 'sponsor.create', 'sponsors', saved.id);
  return saved;
}

export async function insertPaymentRecord(payment, orphan) {
  const [year, month] = String(payment.month).split('-').map(Number);
  if (!orphan?.dbId || !payment.sponsorId || !year || !month) throw new Error('Maklumat bayaran tidak lengkap.');
  const saved = await run(supabase.from('payments').insert({
    orphan_id: orphan.dbId, sponsor_id: payment.sponsorId, amount: Number(payment.amount), year, month,
    payment_date: dateOrNull(payment.paidAt), payment_method: text(payment.method), reference_number: text(payment.reference),
    status: 'paid', legacy_reference: newKey('APP'), notes: payment.actor ? `Direkod oleh ${payment.actor}` : null,
  }).select('id').single());
  audit('payment.create', 'payments', saved.id, { orphan: orphan.id, month: payment.month, amount: Number(payment.amount) });
  return { ...payment, id: saved.id };
}

/** Sponsorship history row for an assignment change. Removing a sponsor is recorded as 'ended' against the previous sponsor. */
export async function insertHistoryRecord({ orphan, previousSponsorId, sponsorId, renewed, userId }) {
  const action = renewed ? 'renewed' : !sponsorId ? 'ended' : previousSponsorId ? 'transferred' : 'assigned';
  const row = { orphan_id: orphan.dbId, sponsor_id: sponsorId || previousSponsorId, previous_sponsor_id: sponsorId ? previousSponsorId || null : null, action, created_by: userId || null,
    notes: orphan.endDate ? `Tempoh ${orphan.startDate || '?'} hingga ${orphan.endDate}` : null };
  if (!row.sponsor_id) return null;
  const saved = await run(supabase.from('sponsorship_history').insert(row).select('*').single());
  audit(`sponsorship.${action}`, 'sponsorship_history', saved.id, { orphan: orphan.id });
  return saved;
}

export async function insertReportRecord({ orphan, content, userId }) {
  const now = new Date();
  const saved = await run(supabase.from('development_reports').insert({
    orphan_id: orphan.dbId, title: 'Laporan perkembangan', content: String(content).trim(), report_date: now.toISOString().slice(0, 10),
    year: now.getFullYear(), quarter: Math.floor(now.getMonth() / 3) + 1, created_by: userId || null,
  }).select('id').single());
  audit('report.create', 'development_reports', saved.id, { orphan: orphan.id });
  return saved;
}

export async function updateStaffRecord(member) {
  const saved = await run(supabase.from('staff_profiles').update({ full_name: text(member.name), role: ROLE_TO_DB[member.role] || 'viewer', active: !!member.active })
    .eq('user_id', member.id).select('user_id').single());
  audit('staff.update', 'staff_profiles', saved.user_id, { role: ROLE_TO_DB[member.role], active: !!member.active });
  return saved;
}

export function ngoToRow(n) {
  return { code: text(n.code)?.toUpperCase() ?? null, name: text(n.name)?.toUpperCase() ?? null, full_name: text(n.fullName), country: text(n.country),
    contact_person: text(n.contactPerson), phone: text(n.phone), email: text(n.email)?.toLowerCase() ?? null, notes: text(n.notes), active: n.active !== false };
}

export async function saveNgoRecord(ngo) {
  const row = ngoToRow(ngo);
  const saved = await run(ngo.id
    ? supabase.from('ngos').update(row).eq('id', ngo.id).select('*').single()
    : supabase.from('ngos').insert(row).select('*').single());
  audit(ngo.id ? 'ngo.update' : 'ngo.create', 'ngos', saved.id, { code: saved.code });
  return saved;
}

export async function deleteNgoRecord(ngo) {
  await run(supabase.from('ngos').delete().eq('id', ngo.id));
  audit('ngo.delete', 'ngos', ngo.id, { code: ngo.code });
}
