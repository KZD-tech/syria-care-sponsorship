import { describe, expect, it } from 'vitest';
import { consentText, payLinkText, receiptText } from '../supabase/functions/send-whatsapp/text.ts';

describe('system WhatsApp wording', () => {
  it('consent message carries the link and the expiry', () => {
    const t = consentText({ sponsorName: 'Ahmad', orphanName: 'Danish', link: 'https://app/tandatangan/x', expiresOn: '2026-12-19' });
    expect(t).toContain('menaja Danish');
    expect(t).toContain('https://app/tandatangan/x');
    expect(t).toContain('19 Disember 2026');
  });

  it('pay link message either asks to pay or invites to Direct Debit with the honest conditions', () => {
    expect(payLinkText({ sponsorName: 'A', link: 'https://app/bayar/x', purpose: 'bayar' })).toContain('membayar tajaan');
    const invite = payLinkText({ sponsorName: 'A', link: 'https://app/bayar/x', purpose: 'daftar' });
    expect(invite).toMatch(/RM1\.00/);
    expect(invite).toMatch(/tidak boleh dipilih/);
    expect(invite).toMatch(/pilihan sahaja/);
  });

  it('receipt message states amount, month and receipt number', () => {
    const t = receiptText({ sponsorName: 'A', receiptNo: 'R-1', orphanName: 'Danish', month: '2026-11', amount: 300, paidAt: '2026-11-28' });
    expect(t).toContain('November 2026');
    expect(t).toContain('R-1');
    expect(t).toContain('28 November 2026');
  });
});
