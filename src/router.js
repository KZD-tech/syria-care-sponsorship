// URL <-> page mapping so the browser Back/Forward buttons, refresh and bookmarks work.
const PATHS = {
  dashboard: '/', orphans: '/anak-yatim', orphanProfile: '/anak-yatim', sponsors: '/penaja', sponsorProfile: '/penaja',
  analytics: '/analisis', ngos: '/ngo', payments: '/bayaran', annualReport: '/laporan-tahunan', reminders: '/peringatan',
  consents: '/surat-persetujuan', staff: '/team', updates: '/perkembangan', myProfile: '/profil-saya', myPayments: '/sejarah-transaksi', activityLog: '/log-aktiviti', messageTemplates: '/ayat-notifikasi',
};
const DETAIL = { orphanProfile: true, sponsorProfile: true };
const SPONSOR_PAGES = new Set(['dashboard', 'orphans', 'orphanProfile', 'updates', 'myProfile', 'myPayments']);

export function pathFor(page, id) {
  const base = PATHS[page] ?? '/';
  return DETAIL[page] && id ? `${base}/${encodeURIComponent(id)}` : base;
}

/** '/anak-yatim/D240670' -> { page: 'orphanProfile', id: 'D240670' }; unknown paths -> { page: null }. */
export function routeFrom(pathname) {
  const parts = String(pathname || '/').replace(/\/+$/, '').split('/').filter(Boolean).map(p => { try { return decodeURIComponent(p); } catch { return p; } });
  if (!parts.length) return { page: 'dashboard', id: null };
  const base = `/${parts[0]}`;
  if (parts.length === 2 && base === PATHS.orphans) return { page: 'orphanProfile', id: parts[1] };
  if (parts.length === 2 && base === PATHS.sponsors) return { page: 'sponsorProfile', id: parts[1] };
  if (parts.length > 1) return { page: null, id: null };
  const page = Object.keys(PATHS).find(key => !DETAIL[key] && PATHS[key] === base);
  return { page: page ?? null, id: null };
}

/** Whether a role may open a page. Sponsors only see their own area; staff management needs super admin. */
export function canOpen(page, { role, canManageStaff = false } = {}) {
  if (!page) return false;
  if (role === 'sponsor') return SPONSOR_PAGES.has(page);
  if (page === 'myProfile' || page === 'myPayments') return false;
  if (page === 'staff' || page === 'activityLog' || page === 'messageTemplates') return canManageStaff;
  return page in PATHS;
}

/** The sponsor signing page lives outside the staff app: '/tandatangan/<64-char token>' -> token ('' when the token is malformed), or null for any other path. */
export function signTokenFrom(pathname) {
  const m = String(pathname || '').match(/^\/tandatangan\/([^/]*)\/?$/);
  if (!m) return null;
  return /^[0-9a-f]{64}$/.test(m[1]) ? m[1] : '';
}

/** True on the page opened from an invitation or reset email. */
export function isPasswordSetupPath(pathname) {
  return /^\/tetapkan-kata-laluan\/?$/.test(String(pathname || ''));
}

/** The sponsor entrance: '/portal' on any host, or any host that starts with 'penaja.' (e.g. penaja.syriacare.org). */
export function isPortalEntry(pathname, hostname = '') {
  return /^\/portal\/?$/.test(String(pathname || '')) || /^penaja\./i.test(String(hostname || ''));
}

/** The sponsor's renewal answer page: '/sambung/<64-char token>' -> token ('' when malformed), or null for any other path. */
export function renewalTokenFrom(pathname) {
  const m = String(pathname || '').match(/^\/sambung\/([^/]*)\/?$/);
  if (!m) return null;
  return /^[0-9a-f]{64}$/.test(m[1]) ? m[1] : '';
}

/** The sponsor's pay page: '/bayar/<64-char token>' -> token ('' when malformed), or null for any other path. '/bayar/selesai' is the result page, not a token. */
export function payTokenFrom(pathname) {
  const m = String(pathname || '').match(/^\/bayar\/([^/]*)\/?$/);
  if (!m || m[1] === 'selesai' || m[1] === 'mandat') return null;
  return /^[0-9a-f]{64}$/.test(m[1]) ? m[1] : '';
}

/** Where Bayarcash returns the payer: '/bayar/selesai?order=SCP...' -> the order number ('' when missing or malformed), or null for any other path. */
export function payResultFrom(pathname, search = '') {
  if (!/^\/bayar\/selesai\/?$/.test(String(pathname || ''))) return null;
  // Bayarcash appends its own parameters (including order_number) to the return address.
  const params = new URLSearchParams(String(search || '').replace(/^\?/, '').replace(/\?/g, '&'));
  const order = params.get('order') || params.get('order_number') || '';
  return /^SCP[0-9A-F]{14}$/.test(order) ? order : '';
}

/** Where Bayarcash returns the payer after a Direct Debit enrolment: '/bayar/mandat?order=SCD...' -> the order number ('' when missing or malformed), or null for any other path. */
export function mandateResultFrom(pathname, search = '') {
  if (!/^\/bayar\/mandat\/?$/.test(String(pathname || ''))) return null;
  const params = new URLSearchParams(String(search || '').replace(/^\?/, '').replace(/\?/g, '&'));
  const order = params.get('order') || params.get('order_number') || '';
  return /^SCD[0-9A-F]{14}$/.test(order) ? order : '';
}
