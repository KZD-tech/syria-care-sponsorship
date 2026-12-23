import { describe, expect, it } from 'vitest';
import { authInviteEmail, authRecoveryEmail, BRAND, consentEmail, esc, longDate, monthName, payLinkEmail, receiptEmail, reminderEmail, rm } from '../supabase/functions/send-email/templates.ts';

describe('email helpers', () => {
  it('escapes HTML and formats money and dates in Malay', () => {
    expect(esc(`<b>"x" & 'y'</b>`)).toBe('&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
    expect(rm(300)).toBe('RM 300');
    expect(rm(1250.5)).toBe('RM 1,250.5');
    expect(monthName('2026-12')).toBe('Disember 2026');
    expect(longDate('2027-01-05')).toBe('5 Januari 2027');
    expect(longDate('')).toBe('');
  });
});

describe('reminder email', () => {
  const base = { sponsorName: 'Ahmad Faizal', month: '2026-12' };
  it('lists unpaid children with the total, and marks overdue ones', () => {
    const r = reminderEmail({ ...base, payments: [{ name: 'Danish', code: 'AY-1', amount: 300, state: 'overdue' }, { name: 'Huda', code: 'AY-2', amount: 300, state: 'due' }] });
    expect(r.subject).toBe('[TERTUNGGAK] PERINGATAN SUMBANGAN TAJAAN DISEMBER 2026 - SYRIA CARE');
    expect(r.html).toContain('Danish');
    expect(r.html).toContain('TERTUNGGAK');
    expect(r.html).toContain('RM 600');
    expect(r.text).toContain('Jumlah: RM 600');
    expect(r.text).toContain('[tertunggak]');
    expect(r.html).not.toContain('Setuju, sambung tajaan');
  });
  it('asks for a renewal decision with WhatsApp answer buttons', () => {
    const r = reminderEmail({ ...base, contracts: [{ name: 'Danish', code: 'AY-1', endDate: '2027-01-10' }] });
    expect(r.subject).toBe('SAMBUNGAN TAJAAN ANAK YATIM SYRIA - SYRIA CARE');
    expect(r.html).toContain('Setuju, sambung tajaan');
    expect(r.html).toContain(`https://wa.me/${BRAND.whatsapp}?text=SETUJU%20-%20Ahmad%20Faizal`);
    expect(r.html).toContain('31 Januari 2027');
    expect(r.html).not.toContain('Potongan automatik');
  });
  it('explains the automatic deduction for AutoInfaq and SI contracts', () => {
    const r = reminderEmail({ ...base, contracts: [{ name: 'Huda', code: 'AY-2', endDate: '2026-11-15', autoDebit: true, ended: true }] });
    expect(r.html).toContain('Tempoh tajaan telah tamat');
    expect(r.html).toContain('tiada potongan automatik dibuat selepas tempoh tajaan tamat');
    expect(r.text).toContain('Potongan automatik');
  });
  it('never lets a name inject markup', () => {
    const r = reminderEmail({ sponsorName: '<script>alert(1)</script>', month: '2026-12', payments: [{ name: '"><img src=x>', code: 'A', amount: 1, state: 'due' }] });
    expect(r.html).not.toContain('<script>');
    expect(r.html).not.toContain('<img src=x>');
    expect(r.html).toContain('&lt;script&gt;');
  });
});

describe('consent email', () => {
  const r = consentEmail({ sponsorName: 'Ahmad', orphanName: 'Danish', orphanCode: 'AY-1', link: 'https://syria-care-sponsorship.vercel.app/tandatangan/' + 'a'.repeat(64), expiresOn: '2026-12-15' });
  it('carries the signing link as a button, as plain text and with the expiry', () => {
    expect(r.subject).toBe('SURAT PERSETUJUAN TAJAAN DANISH - SYRIA CARE');
    expect(r.html.match(/tandatangan\/a{64}/g)).toHaveLength(3); // button, fallback link and its text
    expect(r.html).toContain('15 Disember 2026');
    expect(r.text).toContain('/tandatangan/' + 'a'.repeat(64));
    expect(r.text).toContain('Jangan kongsikannya');
  });
});

describe('receipt email', () => {
  it('summarises the payment and mentions the attachment', () => {
    const r = receiptEmail({ sponsorName: 'Ahmad', receiptNo: 'RSP-202612-001', orphanName: 'Danish', month: '2026-12', amount: 300, paidAt: '2026-12-02', method: 'Pindahan Bank', reference: 'TT123', attached: true });
    expect(r.subject).toBe('RESIT BAYARAN RSP-202612-001 - SYRIA CARE');
    expect(r.html).toContain('RM 300');
    expect(r.html).toContain('2 Disember 2026');
    expect(r.html).toContain('dilampirkan');
    expect(receiptEmail({ sponsorName: 'A', receiptNo: 'R1', orphanName: 'D', month: '2026-12', amount: 1 }).html).not.toContain('dilampirkan');
  });
});

describe('Supabase sign-in emails', () => {
  it('keep the placeholders Supabase fills in', () => {
    const invite = authInviteEmail();
    expect(invite.html).toContain('{{ .ConfirmationURL }}');
    expect(invite.html).toContain('{{ if .Data.sponsor_id }}');
    expect(invite.html).toContain('{{ .Data.full_name }}');
    expect(invite.html).not.toContain('&#39;{{');
    const recovery = authRecoveryEmail();
    expect(recovery.html).toContain('{{ .Email }}');
    expect(recovery.html.match(/\{\{ \.ConfirmationURL \}\}/g).length).toBeGreaterThanOrEqual(2);
  });
});

describe('renewal reply link in the reminder email', () => {
  const link = 'https://syria-care-sponsorship.vercel.app/sambung/' + 'b'.repeat(64);
  const data = { sponsorName: 'Ahmad', month: '2026-12', contracts: [{ name: 'Danish', code: 'AY-1', endDate: '2027-01-10' }] };
  it('offers one "Jawab" button to the in-system answer page, with WhatsApp as the alternative', () => {
    const r = reminderEmail({ ...data, renewalLink: link });
    expect(r.html).toContain('Jawab: sambung atau tidak');
    expect(r.html).toContain(link);
    expect(r.html).toContain('Balas SETUJU');
    expect(r.html).not.toContain('Setuju, sambung tajaan');
    expect(r.text).toContain(link);
  });
  it('keeps the two WhatsApp buttons when there is no link', () => {
    const r = reminderEmail(data);
    expect(r.html).toContain('Setuju, sambung tajaan');
    expect(r.html).not.toContain('Jawab: sambung atau tidak');
  });
});

describe('pay link email', () => {
  const link = 'https://app/bayar/' + 'a'.repeat(64);
  it('invites the sponsor to pay the unpaid months through FPX', () => {
    const r = payLinkEmail({ sponsorName: 'Ahmad <b>', link, purpose: 'bayar' });
    expect(r.subject).toBe('PAUTAN BAYARAN TAJAAN ANAK YATIM - SYRIA CARE');
    expect(r.html).toContain('Bayar sekarang');
    expect(r.html).toContain(link);
    expect(r.html).not.toContain('<b>');
    expect(r.text).toContain(link);
  });
  it('invites the sponsor to register monthly Direct Debit', () => {
    const r = payLinkEmail({ sponsorName: 'Ahmad', link, purpose: 'daftar' });
    expect(r.subject).toBe('JEMPUTAN POTONGAN BULANAN AUTOMATIK (DIRECT DEBIT) - SYRIA CARE');
    expect(r.html).toContain('Daftar potongan bulanan');
    expect(r.text).toContain('Direct Debit');
  });
});
