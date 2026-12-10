// Writes from the app to Supabase. Every write is checked by Row Level Security on the server;
// these helpers only map UI objects to table rows and turn database errors into clear messages.
import { malayMessage } from './malayError';
import { supabase } from './supabase';
import { canonicalMode } from './orphanFilters';
import { LINK_DAYS, consentSnapshot } from './consent';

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
  return new Error(malayMessage(error));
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
    sponsor_id: o.sponsorId || null, payment_type: text(o.typeOfPayment), payment_mode: text(canonicalMode(o.modeOfPayment)), documents_to_send: text(o.toSend),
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
  const row = { name: text(s.name), email: text(s.email)?.toLowerCase() ?? null, phone: text(s.phone), address: text(s.address) };
  // A sponsor editing their own profile never sends the commitment amount: only staff may change it (the database enforces this).
  if (!s.selfEdit) { row.monthly_amount = numberOrNull(s.monthly); row.sponsor_type = s.type === 'Berkumpulan' ? 'group' : 'individual'; }
  return row;
}

export async function saveSponsorRecord(sponsor) {
  const row = sponsorToRow(sponsor);
  if (!row.name) throw new Error('Nama penaja diperlukan.');
  const saved = await run(sponsor.id
    ? supabase.from('sponsors').update(row).eq('id', sponsor.id).select('id, name, phone, email, address, monthly_amount, sponsor_type').single()
    : supabase.from('sponsors').insert({ ...row, external_key: newKey('app') }).select('id, name, phone, email, address, monthly_amount, sponsor_type').single());
  audit(sponsor.id ? 'sponsor.update' : 'sponsor.create', 'sponsors', saved.id);
  return saved;
}

export async function insertPaymentRecord(payment, orphan) {
  const [year, month] = String(payment.month).split('-').map(Number);
  if (!orphan?.dbId || !payment.sponsorId || !year || !month) throw new Error('Maklumat bayaran tidak lengkap.');
  const fields = { amount: Number(payment.amount), payment_date: dateOrNull(payment.paidAt), payment_method: text(payment.method), reference_number: text(payment.reference),
    status: 'paid', legacy_reference: newKey('APP'), notes: payment.actor ? `Direkod oleh ${payment.actor}` : null, proof_path: payment.proofPath || null };
  const { data, error } = await supabase.from('payments').insert({ orphan_id: orphan.dbId, sponsor_id: payment.sponsorId, year, month, ...fields }).select('id').single();
  let saved = data;
  if (error) {
    // Unpaid masterlist months are stored as 'cancelled' rows; recording a payment fills that row in.
    if (error.code !== '23505') throw friendlyError(error);
    const rows = await run(supabase.from('payments').update(fields).eq('orphan_id', orphan.dbId).eq('sponsor_id', payment.sponsorId)
      .eq('year', year).eq('month', month).eq('status', 'cancelled').select('id'));
    if (!rows?.length) throw new Error(`Bayaran ${payment.month} untuk ${orphan.name} sudah direkod.`);
    saved = rows[0];
  }
  audit('payment.create', 'payments', saved.id, { orphan: orphan.id, month: payment.month, amount: Number(payment.amount), proof: !!payment.proofPath });
  return { ...payment, id: saved.id };
}

/** Record that a reminder was sent to a sponsor (append-only audit log). Returns the stored timestamp. */
export async function logReminder({ sponsor, items, channel, by }) {
  const row = await run(supabase.from('audit_events').insert({ action: 'reminder.sent', table_name: 'sponsors', row_id: String(sponsor.id),
    details: { channel, by, orphans: items.map(r => r.orphan.id), kinds: [...new Set(items.flatMap(r => [r.payment === 'due' || r.payment === 'overdue' ? r.payment : null, r.expiry ? 'expiry' : null]).filter(Boolean))] } }).select('at').single());
  return row.at;
}

/** Record that several sponsors were reminded in one go (one audit row per sponsor, written in a single request). Returns { sponsorId: timestamp }. */
export async function logRemindersBulk({ groups, channel, by }) {
  if (!groups.length) return {};
  const rows = groups.map(g => ({ action: 'reminder.sent', table_name: 'sponsors', row_id: String(g.sponsor.id),
    details: { channel, by, bulk: true, orphans: g.items.map(r => r.orphan.id), kinds: [...new Set(g.items.flatMap(r => [r.payment === 'due' || r.payment === 'overdue' ? r.payment : null, r.expiry ? 'expiry' : null]).filter(Boolean))] } }));
  const saved = await run(supabase.from('audit_events').insert(rows).select('at, row_id'));
  return Object.fromEntries((saved || []).map(r => [r.row_id, r.at]));
}

export const PROOF_BUCKET = 'payment-proofs';
export const PROOF_MAX_BYTES = 5 * 1024 * 1024;
const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const PROOF_PICK_MAX_BYTES = 15 * 1024 * 1024; // photos are resized before upload; PDFs are sent as they are

/** Check a proof-of-payment file before upload. Returns an error message or ''. */
export function validateProofFile(file) {
  if (!file) return '';
  if (!PROOF_TYPES.includes(file.type)) return `${file.name}: hanya JPG, PNG, WebP atau PDF dibenarkan.`;
  if (file.type === 'application/pdf' && file.size > PROOF_MAX_BYTES) return `${file.name}: PDF melebihi 5 MB.`;
  if (file.size > PROOF_PICK_MAX_BYTES) return `${file.name}: saiz melebihi 15 MB.`;
  return '';
}

/** Upload one proof to private storage under a random name and return its path. Photos are resized and re-encoded (EXIF removed). */
export async function uploadProof(file) {
  const err = validateProofFile(file);
  if (err) throw new Error(err);
  const pdf = file.type === 'application/pdf';
  const body = pdf ? file : await compressPhoto(file, 2000, 0.85);
  if (body.size > PROOF_MAX_BYTES) throw new Error('Fail melebihi 5 MB walaupun selepas dikecilkan.');
  const id = globalThis.crypto?.randomUUID?.();
  if (!id) throw new Error('Pelayar ini tidak menyokong muat naik fail dengan selamat.');
  const path = `proofs/${id}.${pdf ? 'pdf' : 'jpg'}`;
  const { error } = await supabase.storage.from(PROOF_BUCKET).upload(path, body, { contentType: pdf ? 'application/pdf' : 'image/jpeg', upsert: false });
  if (error) throw new Error(`Bukti gagal dimuat naik: ${malayMessage(error)}`);
  return path;
}

/** Remove an uploaded proof that no payment ended up using (best effort). */
export async function removeProof(path) {
  if (path) await supabase.storage.from(PROOF_BUCKET).remove([path]).catch(() => {});
}

/** Point existing payments at a proof (the same file may serve several payments). Only real payment rows can carry one. */
export async function attachProofToPayments(paymentIds, path) {
  if (!paymentIds.length || !path) throw new Error('Tiada bayaran untuk dilampirkan.');
  const rows = await run(supabase.from('payments').update({ proof_path: path }).in('id', paymentIds).select('id'));
  if (rows.length !== paymentIds.length) throw new Error('Sebahagian bayaran tidak dijumpai. Muat semula halaman dan cuba lagi.');
  audit('payment.proof', 'payments', paymentIds[0], { count: paymentIds.length });
  return rows;
}

/** Short-lived link to a private proof. */
export async function signedProofUrl(path, seconds = 300) {
  const { data, error } = await supabase.storage.from(PROOF_BUCKET).createSignedUrl(path, seconds);
  if (error || !data?.signedUrl) throw friendlyError(error || new Error('Bukti tidak dapat dibuka.'));
  return data.signedUrl;
}

/** Create a signing link for a child's profile. The plain token is returned once; the database keeps only its hash. */
export async function createConsentLink({ orphan, sponsor, days = LINK_DAYS }) {
  if (!orphan?.dbId || !sponsor?.id) throw new Error('Anak dan penaja diperlukan.');
  const { data, error } = await supabase.rpc('consent_create', { p_orphan: orphan.dbId, p_sponsor: sponsor.id, p_snapshot: consentSnapshot(orphan, sponsor), p_days: days });
  if (error) throw friendlyError(error);
  return data; // { id, token, expires_at }
}

/** Withdraw a link that has not been signed yet. */
export async function revokeConsentLink(requestId) {
  const rows = await run(supabase.from('consent_requests').update({ status: 'revoked' }).eq('id', requestId).eq('status', 'sent').select('id'));
  if (!rows.length) throw new Error('Pautan ini sudah tidak aktif.');
  audit('consent.revoke', 'consent_requests', requestId);
}

/** Full record (snapshot and signature) for building the signed PDF. Loaded on demand, not with the list. */
export async function fetchConsentRequest(requestId) {
  return run(supabase.from('consent_requests').select('id, status, snapshot, signature, signer_name, signed_at').eq('id', requestId).single());
}

/** Sponsorship history row for an assignment change. Removing a sponsor is recorded as 'ended' against the previous sponsor. */
/** `end` ({ reason, date, note, originalEnd }) is recorded on an 'ended' row: why and when the sponsor stopped. */
export async function insertHistoryRecord({ orphan, previousSponsorId, sponsorId, renewed, userId, end = null }) {
  const action = renewed ? 'renewed' : !sponsorId ? 'ended' : previousSponsorId ? 'transferred' : 'assigned';
  const row = { orphan_id: orphan.dbId, sponsor_id: sponsorId || previousSponsorId, previous_sponsor_id: sponsorId ? previousSponsorId || null : null, action, created_by: userId || null,
    notes: orphan.endDate ? `Tempoh ${orphan.startDate || '?'} hingga ${orphan.endDate}` : null };
  if (action === 'ended' && end) Object.assign(row, { end_reason: end.reason || null, effective_date: dateOrNull(end.date), original_end: dateOrNull(end.originalEnd), notes: text(end.note) });
  if (!row.sponsor_id) return null;
  const saved = await run(supabase.from('sponsorship_history').insert(row).select('*').single());
  audit(`sponsorship.${action}`, 'sponsorship_history', saved.id, { orphan: orphan.id });
  return saved;
}

export const REPORT_BUCKET = 'report-attachments';
export const REPORT_PHOTO_LIMIT = 4;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_BYTES = 15 * 1024 * 1024;

/** Reject files the browser cannot resize or that are clearly not photos. Returns an error message or ''. */
export function validateReportPhotos(files) {
  if (files.length > REPORT_PHOTO_LIMIT) return `Maksimum ${REPORT_PHOTO_LIMIT} gambar bagi setiap laporan.`;
  const bad = files.find(f => !PHOTO_TYPES.includes(f.type));
  if (bad) return `${bad.name}: hanya JPG, PNG atau WebP dibenarkan.`;
  const big = files.find(f => f.size > PHOTO_MAX_BYTES);
  if (big) return `${big.name}: saiz melebihi 15 MB.`;
  return '';
}

/** Downscale to at most `max` px on the long side and re-encode as JPEG (also strips EXIF such as GPS location). */
export async function compressPhoto(file, max = 1600, quality = 0.82) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Gambar tidak dapat diproses.'))), 'image/jpeg', quality));
}

/** Insert a development report, uploading its photos to private storage first (removed again if the insert fails). */
export async function insertReportRecord({ orphan, content, userId, files = [] }) {
  const err = validateReportPhotos(files);
  if (err) throw new Error(err);
  const now = new Date();
  const id = globalThis.crypto?.randomUUID?.();
  const folder = `reports/${orphan.dbId}/${id || now.getTime()}`;
  const photos = [];
  try {
    for (const [i, file] of files.entries()) {
      const blob = await compressPhoto(file);
      const path = `${folder}/${i + 1}.jpg`;
      const { error } = await supabase.storage.from(REPORT_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) throw new Error(`Gambar ${i + 1} gagal dimuat naik: ${malayMessage(error)}`);
      photos.push(path);
    }
    const saved = await run(supabase.from('development_reports').insert({
      ...(id ? { id } : {}), orphan_id: orphan.dbId, title: 'Laporan perkembangan', content: String(content).trim(), photos,
      report_date: now.toISOString().slice(0, 10), year: now.getFullYear(), quarter: Math.floor(now.getMonth() / 3) + 1, created_by: userId || null,
    }).select('id, orphan_id, title, content, photos, report_date, created_at').single());
    audit('report.create', 'development_reports', saved.id, { orphan: orphan.id, photos: photos.length });
    return saved;
  } catch (error) {
    if (photos.length) await supabase.storage.from(REPORT_BUCKET).remove(photos).catch(() => {});
    throw error;
  }
}

/** Short-lived links for private report photos (path -> url). */
export async function signedPhotoUrls(paths, seconds = 3600) {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(REPORT_BUCKET).createSignedUrls(paths, seconds);
  if (error) throw friendlyError(error);
  return Object.fromEntries((data || []).filter(d => d.signedUrl).map(d => [d.path, d.signedUrl]));
}

export async function updateStaffRecord(member) {
  const saved = await run(supabase.from('staff_profiles').update({ full_name: text(member.name), role: ROLE_TO_DB[member.role] || 'viewer', active: !!member.active })
    .eq('user_id', member.id).select('user_id').single());
  audit('staff.update', 'staff_profiles', saved.user_id, { role: ROLE_TO_DB[member.role], active: !!member.active });
  return saved;
}

export function ngoToRow(n) {
  return { code: text(n.code)?.toUpperCase() ?? null, name: text(n.name)?.toUpperCase() ?? null, full_name: text(n.fullName), country: text(n.country), area: text(n.area),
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

/** These functions raise readable (Malay) messages themselves, so the generic error mapping is skipped. */
async function rpcMessage(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(malayMessage(error));
  return data;
}

/** What still refers to a sponsor: { children, payments, history, consents }. Staff only. */
export async function fetchSponsorUsage(id) {
  return rpcMessage('sponsor_usage', { p_id: id });
}

/** Delete a sponsor that nothing refers to (super admin; the database refuses anything else). */
export async function deleteSponsorRecord(id) {
  await rpcMessage('delete_sponsor', { p_id: id });
}

/** Disable or re-enable a sponsor. Disabling also blocks their portal login. */
export async function setSponsorActiveRecord(id, active) {
  await rpcMessage('set_sponsor_active', { p_id: id, p_active: Boolean(active) });
}

const NOTE_COLUMNS = 'id, sponsor_id, kind, body, follow_up_on, follow_up_done_at, assigned_to, assigned_name, author_id, author_name, created_at';

/** Add a note (and optionally a follow-up) to a sponsor. The text can never be edited afterwards. */
export async function insertNoteRecord({ sponsorId, kind, body, followUpOn, assignee, author }) {
  const saved = await run(supabase.from('sponsor_notes').insert({
    sponsor_id: sponsorId, kind: kind || 'note', body: String(body).trim(), follow_up_on: followUpOn || null,
    assigned_to: assignee?.id || null, assigned_name: assignee?.name || null, author_id: author?.id || undefined, author_name: author?.name || null,
  }).select(NOTE_COLUMNS).single());
  audit('note.create', 'sponsor_notes', saved.id, { sponsor: sponsorId, followUp: !!followUpOn });
  return saved;
}

/** Mark a follow-up as done (or open it again). */
export async function setFollowUpDone(id, done) {
  const saved = await run(supabase.from('sponsor_notes').update({ follow_up_done_at: done ? new Date().toISOString() : null }).eq('id', id).select(NOTE_COLUMNS).single());
  audit(done ? 'followup.done' : 'followup.reopen', 'sponsor_notes', id);
  return saved;
}

/** Everything recorded in the audit trail about one sponsor (reminders, invitations, status changes), newest first. */
export async function fetchSponsorEvents(sponsorId, limit = 100) {
  return run(supabase.from('audit_events').select('id, at, actor, action, details').eq('table_name', 'sponsors').eq('row_id', String(sponsorId)).order('at', { ascending: false }).limit(limit));
}
