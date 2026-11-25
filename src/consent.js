// Digital sponsor consent: link status, the snapshot a sponsor agrees to, and the message that carries the link.
import { REMINDER_CONTACT } from './reminders';

export const LINK_DAYS = 14;

export const CONSENT_LABEL = { none: 'Belum dihantar', pending: 'Menunggu tandatangan', signed: 'Ditandatangani', expired: 'Tamat tempoh', revoked: 'Dibatalkan' };

/** The latest request of a child -> what to show. `consent` is the object attached to the child by the loader. */
export function consentStatus(consent, now = Date.now()) {
  if (!consent) return 'none';
  if (consent.status === 'signed') return 'signed';
  if (consent.status === 'revoked') return 'revoked';
  return consent.expiresAt && new Date(consent.expiresAt).getTime() <= now ? 'expired' : 'pending';
}

export function mapConsent(row) {
  return { requestId: row.id, status: row.status, expiresAt: row.expires_at, createdAt: row.created_at, signedAt: row.signed_at || '', signerName: row.signer_name || '' };
}

/** Attach each child's latest consent request (rows may arrive in any order). Mutates and returns the list. */
export function attachConsents(orphans, rows) {
  const byDbId = new Map(orphans.map(o => [o.dbId, o]));
  [...rows].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).forEach(row => {
    const orphan = byDbId.get(row.orphan_id);
    if (orphan) orphan.consent = mapConsent(row);
  });
  return orphans;
}

const ORPHAN_FIELDS = ['id', 'scCode', 'name', 'arabicName', 'gender', 'yearOfBirth', 'age', 'location', 'fatherName', 'fatherStatus', 'motherName', 'motherStatus', 'startDate', 'endDate', 'durationMonths', 'monthlyAmount'];
const SPONSOR_FIELDS = ['id', 'name', 'phone', 'email', 'code', 'monthly'];
const pick = (source, fields) => Object.fromEntries(fields.filter(f => source?.[f] !== undefined && source[f] !== null && source[f] !== '').map(f => [f, source[f]]));

/** Exactly what the sponsor is shown and agrees to; stored with the request so the signed copy never changes afterwards. */
export function consentSnapshot(orphan, sponsor) {
  return { orphan: pick(orphan, ORPHAN_FIELDS), sponsor: pick(sponsor, SPONSOR_FIELDS) };
}

export const consentLink = (token, origin) => `${String(origin).replace(/\/$/, '')}/tandatangan/${token}`;

const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
export const longDate = iso => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export function consentMessage({ sponsor, orphan, link, expiresAt }) {
  return [
    `Assalamualaikum ${sponsor.name},`,
    '',
    `Terima kasih kerana menaja ${orphan.name} melalui Syria Care.`,
    '',
    'Sila semak profil anak tajaan dan sahkan persetujuan tuan/puan secara digital melalui pautan ini:',
    link,
    '',
    expiresAt ? `Pautan ini sah sehingga ${longDate(expiresAt)} dan hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.` : 'Pautan ini hanya untuk tuan/puan. Jangan kongsikan kepada orang lain.',
    `Jika ada soalan, hubungi ${REMINDER_CONTACT.whatsapp} atau ${REMINDER_CONTACT.email}.`,
    '',
    'Jazakallahu khairan.',
    'Syria Care',
  ].join('\n');
}

export const consentSubject = orphan => `Persetujuan tajaan ${orphan.name} - Syria Care`;

/** Returns a message for the first problem, or ''. */
export function validateSignature({ agreed, signature, name }) {
  if (!agreed) return 'Sila tandakan kotak persetujuan.';
  if (!String(name || '').trim() || String(name).trim().length < 2) return 'Sila masukkan nama penuh.';
  if (!signature) return 'Sila lukis atau taip tandatangan anda.';
  return '';
}

/** A signing link is a 64-character hex token. */
export const TOKEN_PATTERN = /^[0-9a-f]{64}$/;
