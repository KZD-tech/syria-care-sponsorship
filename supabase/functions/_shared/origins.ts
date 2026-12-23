// Where the web app lives. Set APP_ORIGIN on the host (Vercel) when the address changes; no code edit is needed.
// EXTRA_ORIGINS (optional, comma separated) keeps older addresses working, for example while links sent from an old domain are still in use.
export const APP_ORIGIN = (Deno.env.get('APP_ORIGIN') ?? 'https://sponsorship.syriacare.org.my').replace(/\/+$/, '');
const extra = (Deno.env.get('EXTRA_ORIGINS') ?? '').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean);
export const ALLOWED_ORIGINS = [APP_ORIGIN, ...extra, 'http://localhost:5173', 'http://localhost:4173'];
