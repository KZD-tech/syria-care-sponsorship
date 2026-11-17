export function getSponsorAccess() {
  if (typeof window === 'undefined') return { sponsorId: null, invalid: false };
  const raw = new URLSearchParams(window.location.search).get('sponsor');
  if (!raw) return { sponsorId: null, invalid: false };
  const sponsorId = Number(raw);
  return Number.isInteger(sponsorId) && sponsorId > 0 ? { sponsorId, invalid: false } : { sponsorId: null, invalid: true };
}

export function sponsorAccessUrl(sponsorId, baseUrl) {
  const base = baseUrl || (typeof window !== 'undefined' ? window.location.origin : 'http://127.0.0.1:5175');
  return `${base}/?sponsor=${encodeURIComponent(sponsorId)}`;
}
