// Sign-in emails (invitation, set password) sent through Resend with the Syria Care templates, instead of Supabase's own mailer.
// The link comes from Supabase (auth.admin.generateLink: it creates the invited account or the recovery token but sends nothing), and the
// email carries it. Without RESEND_API_KEY everything falls back to Supabase's mailer, as before.
import { BRAND, authInviteEmail, authRecoveryEmail, esc, type Rendered } from '../send-email/templates.ts';
import { APP_ORIGIN } from './origins.ts';

export const resendConfigured = () => Boolean(Deno.env.get('RESEND_API_KEY'));
const brand = () => ({ ...BRAND, site: APP_ORIGIN, logo: Deno.env.get('EMAIL_LOGO_URL') ?? `${APP_ORIGIN}/syria-care-logo.png` });

type Vars = { url: string; name?: string; sponsor?: boolean; email?: string };

/** Fills the Go-template placeholders of the Supabase email templates (see send-email/templates.ts) with real values. */
export function fillAuth(r: Rendered, v: Vars): Rendered {
  const sub = (s: string, safe: (x: string) => string) => s
    .replace(/\{\{ if \.Data\.full_name \}\} \{\{ \.Data\.full_name \}\}\{\{ end \}\}/g, v.name ? ` ${safe(v.name)}` : '')
    .replace(/\{\{ if \.Data\.sponsor_id \}\}([\s\S]*?)\{\{ else \}\}([\s\S]*?)\{\{ end \}\}/g, (_m, a: string, b: string) => (v.sponsor ? a : b))
    .replace(/\{\{ \.ConfirmationURL \}\}/g, () => safe(v.url))
    .replace(/\{\{ \.Email \}\}/g, () => safe(v.email ?? ''));
  return { subject: sub(r.subject, x => x), html: sub(r.html, esc), text: sub(r.text, x => x) };
}

export const inviteMail = (v: Vars) => fillAuth(authInviteEmail(brand()), v);
export const recoveryMail = (v: Vars) => fillAuth(authRecoveryEmail(brand()), v);

export async function sendMail(to: string, r: Rendered): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: Deno.env.get('EMAIL_FROM') ?? `Syria Care <${BRAND.email}>`, to: [to], reply_to: Deno.env.get('EMAIL_REPLY_TO') ?? BRAND.email, subject: r.subject, html: r.html, text: r.text }),
  }).catch(() => null);
  if (!res) return { ok: false, error: 'Tiada sambungan' };
  if (res.ok) return { ok: true };
  const body = await res.json().catch(() => ({}));
  return { ok: false, error: String(body?.message ?? `Ralat ${res.status}`).slice(0, 200) };
}

// deno-lint-ignore no-explicit-any
type Admin = any;

/** Creates the invited account and mails the invitation. { userId } on success, { existing: true } when the email already has an account, { error } otherwise. */
export async function inviteByMail(admin: Admin, email: string, redirectTo: string, data: Record<string, unknown>): Promise<{ userId?: string; existing?: boolean; error?: string }> {
  if (!resendConfigured()) {
    const { data: out, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo, data });
    if (error) return /already|registered|exists/i.test(error.message) ? { existing: true } : { error: error.message };
    return { userId: out.user.id };
  }
  const { data: out, error } = await admin.auth.admin.generateLink({ type: 'invite', email, options: { redirectTo, data } });
  if (error) return /already|registered|exists/i.test(error.message) ? { existing: true } : { error: error.message };
  const url = out?.properties?.action_link;
  const userId = out?.user?.id;
  if (!url || !userId) return { error: 'no link' };
  const sent = await sendMail(email, inviteMail({ url, name: typeof data.full_name === 'string' ? data.full_name : undefined, sponsor: Boolean(data.sponsor_id), email }));
  if (!sent.ok) { await admin.auth.admin.deleteUser(userId); return { error: sent.error ?? 'send failed' }; }
  return { userId };
}

/** Mails a set-password link to an existing account. */
export async function recoveryByMail(admin: Admin, anon: Admin, email: string, redirectTo: string, sponsor = false): Promise<{ ok: boolean; error?: string }> {
  if (!resendConfigured()) {
    const { error } = await anon.auth.resetPasswordForEmail(email, { redirectTo });
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
  const url = data?.properties?.action_link;
  if (error || !url) return { ok: false, error: error?.message ?? 'no link' };
  return sendMail(email, recoveryMail({ url, email, sponsor }));
}
