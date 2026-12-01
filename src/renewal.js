// Renewal answers: the sponsor says "sambung" or "tidak" from a private link; staff then extend the sponsorship.
import { TODAY, addMonths } from './domain';

export const RENEWAL_TOKEN = /^[0-9a-f]{64}$/;
export const renewalLink = (token, origin) => `${String(origin).replace(/\/$/, '')}/sambung/${token}`;
/** Used for previews only: it has the right shape but works for nobody. */
export const PREVIEW_TOKEN = '0'.repeat(64);

const day = iso => (iso ? String(iso).slice(0, 10) : '');

/** What the sponsor is shown (and what is stored with the request): the children whose contract is ending or has ended. */
export function renewalSnapshot(group) {
  return {
    sponsor: { name: group.sponsor.name },
    children: group.items.filter(r => r.expiry && r.orphan.endDate).map(r => ({ id: r.orphan.dbId || r.orphan.id, code: r.orphan.id, name: r.orphan.name, end_date: day(r.orphan.endDate), auto_debit: Boolean(r.autoDebit), ended: Boolean(r.ended) })),
  };
}

export function mapRenewal(row) {
  const snap = row.snapshot || {};
  return { id: row.id, sponsorId: row.sponsor_id, status: row.status, children: Array.isArray(snap.children) ? snap.children : [], expiresAt: row.expires_at, createdAt: row.created_at,
    respondedAt: row.responded_at || '', note: row.note || '', handledAt: row.handled_at || '', handledName: row.handled_name || '' };
}

/** 'sent' | 'expired' | 'agreed' | 'declined' | 'revoked', as the staff see it. */
export function renewalState(r, now = Date.now()) {
  if (r.status === 'sent' && r.expiresAt && new Date(r.expiresAt).getTime() <= now) return 'expired';
  return r.status;
}

/** The latest request that was not withdrawn (newest first), or null. */
export function latestRenewal(renewals, sponsorId) {
  return renewals.filter(r => r.sponsorId === sponsorId && r.status !== 'revoked').sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
}

/** Answers the team has not dealt with yet, oldest first. */
export function unhandledAnswers(renewals) {
  return renewals.filter(r => (r.status === 'agreed' || r.status === 'declined') && !r.handledAt).sort((a, b) => String(a.respondedAt).localeCompare(String(b.respondedAt)));
}

/**
 * Proposed new contract for each child the sponsor agreed to continue: starts the day after the old end (or today if that has passed),
 * same length as before. `orphans` are the app's children, matched by code.
 */
export function proposeRenewal(request, orphans, today = TODAY) {
  const byCode = new Map(orphans.map(o => [o.id, o]));
  return request.children.map(c => {
    const orphan = byCode.get(c.code);
    if (!orphan) return null;
    const oldEnd = orphan.endDate || c.end_date;
    const [y, m, d] = String(oldEnd || today).split('-').map(Number);
    const dayAfter = oldEnd ? new Date(y, m - 1, d + 1) : null;
    const iso = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const startDate = dayAfter && iso(dayAfter) > today ? iso(dayAfter) : today;
    const durationMonths = orphan.durationMonths === 6 ? 6 : 12;
    return { orphan, code: c.code, autoDebit: Boolean(c.auto_debit), startDate, durationMonths, endDate: addMonths(startDate, durationMonths) };
  }).filter(Boolean);
}
