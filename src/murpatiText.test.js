import { describe, expect, it } from 'vitest';
import { BODIES, LINK_PATTERN, renderText } from '../supabase/functions/send-reminders/text.ts';
import { REMINDER_TEMPLATES } from './reminderPayload';

const token = 'a'.repeat(64);

describe('Murpati reminder text', () => {
  it('uses the same wording as the Meta templates', () => {
    for (const [name, t] of Object.entries(REMINDER_TEMPLATES)) expect(BODIES[name]).toBe(t.body);
  });

  it('fills in the variables and adds the link on its own lines', () => {
    const text = renderText('payment_reminder', ['Ahmad', 'Disember 2026', 'Danish', 'RM 300'], `https://app.example/bayar/${token}`);
    expect(text).toContain('Assalamualaikum Ahmad,\n\nPeringatan mesra');
    expect(text).toContain('bulan Disember 2026:\n\nAnak tajaan: Danish\nJumlah: RM 300\n\nJika sudah');
    expect(text.endsWith(`\n\nBayar dalam talian (FPX, DuitNow atau kad):\nhttps://app.example/bayar/${token}\n\nSyria Care`)).toBe(true);
    expect(renderText('contract_renewal', ['A', 'B', 'C'])).not.toContain('http');
  });

  it('only accepts the right kind of private link for each message', () => {
    expect(LINK_PATTERN.payment_reminder.test(`https://app.example/bayar/${token}`)).toBe(true);
    expect(LINK_PATTERN.payment_reminder.test(`https://app.example/sambung/${token}`)).toBe(false);
    expect(LINK_PATTERN.contract_renewal.test(`https://app.example/sambung/${token}`)).toBe(true);
    expect(LINK_PATTERN.payment_reminder.test(`https://evil.example/bayar/${token} http://x`)).toBe(false);
    expect(LINK_PATTERN.payment_reminder.test(`http://app.example/bayar/${token}`)).toBe(false);
  });
});
