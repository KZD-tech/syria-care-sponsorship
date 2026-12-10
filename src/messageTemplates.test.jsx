import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MESSAGE_DEFS, bodyFor, fill, validateBody } from '../supabase/functions/_shared/messageDefs.ts';
import { renderText, BODIES } from '../supabase/functions/send-reminders/text.ts';
import { consentText, payLinkText, receiptText } from '../supabase/functions/send-whatsapp/text.ts';
import { REMINDER_TEMPLATES } from './reminderPayload';

vi.mock('./messageTemplatesApi', () => ({
  loadMessageTemplates: vi.fn(async () => ({})),
  saveMessageTemplate: vi.fn(async () => {}),
  resetMessageTemplate: vi.fn(async () => {}),
}));
import { saveMessageTemplate } from './messageTemplatesApi';
import MessageTemplates from './MessageTemplates.jsx';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('message definitions', () => {
  it('every default is valid and reminder defaults match the Meta templates', () => {
    for (const d of MESSAGE_DEFS) expect(validateBody(d.key, d.body)).toBe('');
    const ids = { payment_reminder: ['sponsor', 'bulan', 'anak', 'jumlah'], contract_renewal: ['sponsor', 'anak', 'tarikh'], autodebit_renewal: ['sponsor', 'anak', 'tarikh'] };
    for (const [k, list] of Object.entries(ids)) {
      const numeric = MESSAGE_DEFS.find(d => d.key === k).body.replace(/\{\{(\w+)\}\}/g, (_m, id) => `{{${list.indexOf(id) + 1}}}`);
      expect(numeric).toBe(REMINDER_TEMPLATES[k].body);
    }
  });
  it('rejects unknown or missing placeholders and over-long text', () => {
    expect(validateBody('consent', 'Salam {{sponsor}} {{foo}} {{pautan}}')).toMatch(/foo/);
    expect(validateBody('consent', 'Salam {{sponsor}} tanpa pautan di sini')).toMatch(/pautan/);
    expect(validateBody('consent', 'x'.repeat(1501))).toMatch(/panjang/);
    expect(validateBody('nope', 'Salam {{sponsor}} abc def')).toMatch(/tidak dikenali/);
  });
  it('an invalid override is ignored and the default is sent', () => {
    expect(bodyFor('consent', { consent: 'rosak {{foo}}' })).toBe(MESSAGE_DEFS.find(d => d.key === 'consent').body);
  });
  it('the database rules list the same placeholders as the definitions', () => {
    const sql = readFileSync('supabase/migrations/0024_email_message_templates.sql', 'utf8');
    const rules = JSON.parse(sql.match(/select '(\{"payment_reminder".*?\})'::jsonb/)[1]);
    for (const d of MESSAGE_DEFS) expect(rules[d.key]).toEqual({ vars: d.vars.map(v => v.id), required: d.vars.filter(v => v.required).map(v => v.id), ...(d.single ? { single: true } : {}) });
  });
});

describe('sending uses the override', () => {
  it('reminders', () => {
    const o = { payment_reminder: 'Salam {{sponsor}}, {{jumlah}} untuk {{anak}} ({{bulan}}).' };
    expect(renderText('payment_reminder', ['Aminah', 'Disember 2026', 'Ahmad', 'RM 300'], undefined, o)).toBe('Salam Aminah, RM 300 untuk Ahmad (Disember 2026).');
    expect(renderText('payment_reminder', ['A', 'B', 'C', 'D'])).toBe(BODIES.payment_reminder.replace('{{1}}', 'A').replace('{{2}}', 'B').replace('{{3}}', 'C').replace('{{4}}', 'D'));
  });
  it('consent, pay link and receipt', () => {
    expect(consentText({ sponsorName: 'A', orphanName: 'B', link: 'https://x/y' }, { consent: 'Hi {{sponsor}} {{anak}} {{pautan}}' })).toBe('Hi A B https://x/y');
    expect(payLinkText({ sponsorName: 'A', link: 'L', purpose: 'daftar' }, { pay_link_daftar: 'Daftar {{sponsor}}: {{pautan}}' })).toBe('Daftar A: L');
    expect(payLinkText({ sponsorName: 'A', link: 'L', purpose: 'bayar' }, { pay_link_daftar: 'Daftar {{sponsor}}: {{pautan}}' })).toContain('membayar tajaan');
    expect(receiptText({ sponsorName: 'A', receiptNo: 'R1', orphanName: 'B', month: '2026-12', amount: 10 }, { receipt: 'Resit {{resit}} {{bulan}}{{tarikh_ayat}}' })).toBe('Resit R1 Disember 2026');
    expect(fill('{{x}}-{{y}}', { x: '1' })).toBe('1-');
  });
});

describe('MessageTemplates page', () => {
  it('previews with sample data and saves a valid change', async () => {
    render(<MessageTemplates canEdit />);
    fireEvent.click(await screen.findByText('Pautan bayar'));
    const box = await screen.findByLabelText('Ayat Pautan bayar');
    fireEvent.change(box, { target: { value: 'Salam {{sponsor}}, klik {{pautan}} ya' } });
    expect(screen.getByLabelText('Pratonton Pautan bayar').textContent).toContain('Salam Puan Aminah, klik https://');
    const section = screen.getByRole('region', { name: 'Pautan bayar' });
    fireEvent.click(section.querySelector('button.btn-primary'));
    await waitFor(() => expect(saveMessageTemplate).toHaveBeenCalledWith('pay_link_bayar', 'Salam {{sponsor}}, klik {{pautan}} ya'));
  });
  it('blocks saving when a required placeholder is missing', async () => {
    render(<MessageTemplates canEdit />);
    fireEvent.click(await screen.findByText('Pautan bayar'));
    fireEvent.change(await screen.findByLabelText('Ayat Pautan bayar'), { target: { value: 'Salam tanpa pautan langsung' } });
    expect((await screen.findAllByRole('alert'))[0].textContent).toMatch(/pautan/);
    expect(screen.getByRole('region', { name: 'Pautan bayar' }).querySelector('button.btn-primary').disabled).toBe(true);
  });
  it('is read-only without permission', async () => {
    render(<MessageTemplates canEdit={false} />);
    fireEvent.click(await screen.findByText('Pautan bayar'));
    expect((await screen.findByLabelText('Ayat Pautan bayar')).readOnly).toBe(true);
  });
  it('has an Emel tab beside WhatsApp, showing one message at a time', async () => {
    render(<MessageTemplates canEdit />);
    expect(await screen.findByRole('tab', { name: 'WhatsApp' })).toBeTruthy();
    expect(screen.queryByText('Emel resit: subjek')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Emel' }));
    fireEvent.click(await screen.findByText('Emel resit: subjek'));
    expect(await screen.findByLabelText('Ayat Emel resit: subjek')).toBeTruthy();
    expect(screen.queryByLabelText('Ayat Emel peringatan: subjek')).toBeNull();
  });
});
