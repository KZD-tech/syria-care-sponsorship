// Errors that come from the browser, Supabase or the network are in English. This turns the common ones into Malay and leaves
// messages that are already Malay (written by our own functions and database rules) untouched.
const RULES = [
  [/failed to fetch|networkerror|network request failed|load failed|fetch failed/i, 'Tiada sambungan internet. Semak sambungan anda dan cuba lagi.'],
  [/jwt expired|invalid jwt|token (is )?expired|not authenticated|auth session missing/i, 'Sesi telah tamat. Sila log masuk semula.'],
  [/row-level security|permission denied|not authorized|unauthorized|forbidden/i, 'Anda tiada kebenaran untuk membuat perubahan ini.'],
  [/duplicate key|already exists/i, 'Rekod yang sama sudah wujud.'],
  [/timeout|timed out|statement timeout/i, 'Permintaan mengambil masa terlalu lama. Cuba lagi.'],
  [/violates foreign key/i, 'Rekod ini masih digunakan di tempat lain.'],
  [/violates (check|not-null)|invalid input syntax/i, 'Sebahagian maklumat tidak sah. Semak semula borang.'],
  [/payload too large|entity too large|exceeded the maximum allowed size/i, 'Fail terlalu besar.'],
  [/bucket not found|object not found/i, 'Fail tidak dijumpai.'],
  [/too many requests|rate limit/i, 'Terlalu banyak percubaan. Cuba sebentar lagi.'],
];

/** Malay text for an error (or message). Unknown messages are returned as they are. */
export function malayMessage(error, fallback = 'Ralat tidak diketahui.') {
  const text = String(error?.message ?? error ?? '').trim();
  if (!text) return fallback;
  const rule = RULES.find(([re]) => re.test(text));
  return rule ? rule[1] : text;
}
