// NGO validation shared by the NGO page and its tests.
export const NGO_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{0,19}$/;

/** Returns an error message, or '' when the NGO can be saved. */
export function validateNgo(form, existing = []) {
  const code = String(form.code || '').trim().toUpperCase();
  const name = String(form.name || '').trim().toUpperCase();
  if (!NGO_CODE_PATTERN.test(code)) return 'Kod NGO mesti 1-20 aksara: huruf besar, nombor, - atau _.';
  if (!name) return 'Nama NGO diperlukan.';
  if (existing.some(n => n.id !== form.id && n.code === code)) return `Kod ${code} sudah digunakan.`;
  if (existing.some(n => n.id !== form.id && n.name === name)) return `Nama ${name} sudah digunakan.`;
  if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'Emel tidak sah.';
  return '';
}
