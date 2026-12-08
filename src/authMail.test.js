globalThis.Deno ??= { env: { get: () => undefined } };
import { describe, expect, it } from 'vitest';
const { inviteMail, recoveryMail } = await import('../supabase/functions/_shared/authMail.ts');

describe('auth emails through Resend', () => {
  it('fills every placeholder of the invitation', () => {
    const r = inviteMail({ url: 'https://x.test/a?b=1&c=2', name: 'Aina <b>', sponsor: true, email: 'a@b.com' });
    for (const part of [r.html, r.text]) expect(part).not.toMatch(/\{\{|\}\}/);
    expect(r.html).toContain('https://x.test/a?b=1&amp;c=2');
    expect(r.html).toContain('Aina &lt;b&gt;');
    expect(r.text).toContain('https://x.test/a?b=1&c=2');
  });
  it('fills the set-password email', () => {
    const r = recoveryMail({ url: 'https://x.test/r', email: 'a@b.com' });
    expect(r.html + r.text).not.toMatch(/\{\{/);
    expect(r.html).toContain('https://x.test/r');
  });
  it('invitation without a name and for staff has no leftovers', () => {
    const r = inviteMail({ url: 'https://x.test/i', sponsor: false });
    expect(r.html + r.text).not.toMatch(/\{\{/);
  });
});

describe('login code email', () => {
  it('carries only the digits and no leftovers', async () => {
    const { loginCodeEmail } = await import('../supabase/functions/send-email/templates.ts');
    const r = loginCodeEmail({ code: '12<b>3456', minutes: 10 });
    expect(r.subject).toContain('123456');
    expect(r.html).toContain('123456');
    expect(r.html + r.text).not.toMatch(/\{\{|<b>/);
  });
});
