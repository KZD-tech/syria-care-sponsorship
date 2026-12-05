// Lets the server functions (written for Supabase Edge / Deno) run on Vercel (Node) without changing their code.
// Deno.env.get reads Vercel environment variables; the Supabase connection falls back to the VITE_ values the site already has.
const FALLBACK = { SUPABASE_URL: 'VITE_SUPABASE_URL', SUPABASE_ANON_KEY: 'VITE_SUPABASE_ANON_KEY' };
globalThis.Deno ??= {
  env: { get: key => process.env[key] || (FALLBACK[key] ? process.env[FALLBACK[key]] : undefined) || undefined },
  serve: handler => { globalThis.__denoHandler = handler; },
};
