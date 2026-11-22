// Click-to-chat helpers: the admin presses a button, WhatsApp (app or Web) opens with the sponsor's number and a
// ready message, and the admin presses Send. No third-party service or API key is involved.

const FOREIGN_PREFIXES = ['65', '673', '62', '966', '971', '974', '965', '968', '973', '44', '1'];

/**
 * Sponsor phone as stored in the masterlist -> international digits for wa.me, or '' if it is not usable.
 * Handles 012-3456789, 6012..., +60 12..., 123456789 (missing leading 0), several numbers in one cell
 * ("012.../013..." or "012... & 013...": the first valid one is used) and foreign numbers that already carry a country code.
 */
export function normalizePhone(raw) {
  for (const part of String(raw || '').split(/[/&,;]|\bdan\b|\bor\b/i)) {
    const digits = normalizeOne(part);
    if (digits) return digits;
  }
  return '';
}

function normalizeOne(text) {
  const digits = text.replace(/\D/g, '');
  if (digits.length < 8) return '';
  if (digits.startsWith('60')) return digits.length >= 10 && digits.length <= 12 ? digits : '';
  if (digits.startsWith('0')) return digits.length >= 9 && digits.length <= 11 ? `6${digits}` : '';
  // Malaysian mobile without its leading 0 (1x...), or written as 61x... (6 + 1x...).
  if (/^1[0-9]/.test(digits) && (digits.length === 9 || digits.length === 10)) return `60${digits}`;
  if (/^61[0-9]/.test(digits) && (digits.length === 10 || digits.length === 11)) return `60${digits.slice(1)}`;
  if (FOREIGN_PREFIXES.some(p => digits.startsWith(p)) && digits.length >= 8 && digits.length <= 13) return digits;
  return '';
}

/** Readable form of a normalised number, e.g. +60 12-345 6789. */
export function formatPhone(digits) {
  if (!digits) return '';
  if (digits.startsWith('60')) {
    const local = digits.slice(2);
    const split = local.startsWith('11') ? 3 : 2;
    return `+60 ${local.slice(0, split)}-${local.slice(split, -4)} ${local.slice(-4)}`;
  }
  return `+${digits}`;
}

export function whatsappLink(digits, text) {
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function emailLink(email, subject, body) {
  return `mailto:${encodeURIComponent(email).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
