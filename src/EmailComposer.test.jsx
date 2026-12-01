import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import EmailComposer from './EmailComposer.jsx';
import Reminders from './Reminders.jsx';
import { LinkDialog } from './ConsentCenter.jsx';

afterEach(cleanup);
const T = '2026-12-20';
const sponsor = { id: 's1', name: 'Ahmad Faizal', email: 'ahmad@example.com', phone: '012-3456789', monthly: 300 };
const group = { sponsor, month: '2026-12', items: [{ orphan: { id: 'AY-1', name: 'Danish', endDate: '2027-06-09' }, payment: 'overdue', amount: 300, expiry: false }] };
const preview = { subject: 'Peringatan sumbangan tajaan Disember 2026 - Syria Care', html: '<html><body><p>Pratonton</p></body></html>', text: 't', to: 'ahmad@example.com' };

describe('EmailComposer', () => {
  it('previews the branded email in a sandboxed frame and asks the server for exactly the reminder data', async () => {
    const load = vi.fn().mockResolvedValue(preview);
    render(<EmailComposer group={group} today={T} emailEnabled onSend={vi.fn()} onClose={() => {}} load={load} />);
    const frame = await screen.findByTitle('Pratonton emel');
    expect(frame.getAttribute('sandbox')).toBe(''); // no scripts, no navigation out of the preview
    expect(frame.getAttribute('srcdoc')).toContain('Pratonton');
    expect(load).toHaveBeenCalledWith({ kind: 'reminder', sponsorId: 's1', data: { month: '2026-12', payments: [{ name: 'Danish', code: 'AY-1', amount: 300, state: 'overdue' }], contracts: [] } });
  });

  it('sends from the system and says so, or shows why it could not', async () => {
    const onSend = vi.fn().mockResolvedValueOnce({ configured: true, results: [{ sponsorId: 's1', ok: false, error: 'Tiada emel yang sah.' }] }).mockResolvedValueOnce({ configured: true, results: [{ sponsorId: 's1', ok: true }] });
    render(<EmailComposer group={group} today={T} emailEnabled onSend={onSend} onClose={() => {}} load={vi.fn().mockResolvedValue(preview)} />);
    await screen.findByTitle('Pratonton emel');
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Tiada emel yang sah/);
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel/ }));
    expect((await screen.findByRole('status', { name: '' })).textContent).toMatch(/Emel dihantar/);
    expect(screen.queryByRole('button', { name: /Hantar emel/ })).toBeNull();
  });

  it('still previews and offers the mail app when sending is not switched on', async () => {
    const onFallbackSent = vi.fn();
    render(<EmailComposer group={group} today={T} emailEnabled={false} onSend={vi.fn()} onFallbackSent={onFallbackSent} onClose={() => {}} load={vi.fn().mockResolvedValue(preview)} />);
    await screen.findByTitle('Pratonton emel');
    expect(screen.queryByRole('button', { name: /Hantar emel/ })).toBeNull();
    const link = screen.getByRole('link', { name: /Buka dalam aplikasi emel/ });
    expect(link.getAttribute('href')).toMatch(/^mailto:ahmad@example\.com/);
    fireEvent.click(link);
    expect(onFallbackSent).toHaveBeenCalled();
  });

  it('explains a failed preview without blocking the fallback', async () => {
    render(<EmailComposer group={group} today={T} onSend={vi.fn()} onClose={() => {}} load={vi.fn().mockRejectedValue(new Error('Pratonton emel tidak dapat dimuatkan.'))} />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Pratonton tidak dapat dimuatkan/);
    expect(screen.getByRole('link', { name: /Buka dalam aplikasi emel/ })).toBeTruthy();
  });
});

describe('Peringatan: hantar emel berjenama', () => {
  const orphans = [{ id: 'AY-2', name: 'Huda', sponsorId: 's1', startDate: '2026-06-10', endDate: '2027-06-09', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL' }];
  it('keeps the bulk email button off until sending is connected, then sends the chosen sponsors', async () => {
    const onSendEmail = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 's1', ok: true }] });
    const { unmount } = render(<Reminders orphans={orphans} sponsors={[sponsor]} payments={[]} onPay={() => {}} onSent={() => {}} today={T} />);
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    expect(screen.getByRole('button', { name: /Hantar emel berjenama/ }).disabled).toBe(true);
    unmount();
    render(<Reminders orphans={orphans} sponsors={[sponsor]} payments={[]} onPay={() => {}} onSent={() => {}} onSendEmail={onSendEmail} emailEnabled today={T} />);
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel berjenama/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Hasil penghantaran API' });
    expect(dialog.textContent).toMatch(/1 emel dihantar/);
    expect(onSendEmail.mock.calls[0][0]).toHaveLength(1);
  });
});

describe('Pautan tandatangan: hantar emel berjenama', () => {
  const created = { token: 'a'.repeat(64), expires_at: '2026-12-31T00:00:00Z' };
  const orphan = { id: 'AY-1', name: 'Danish' };
  it('emails the signing link with the child and expiry', async () => {
    const onEmail = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 's1', ok: true }] });
    render(<LinkDialog orphan={orphan} sponsor={sponsor} created={created} emailEnabled onEmail={onEmail} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel berjenama/ }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/Emel dihantar kepada ahmad@example.com/));
    expect(onEmail.mock.calls[0][0].link).toMatch(/\/tandatangan\/a{64}$/);
  });
  it('shows no branded-email button until sending is on', () => {
    render(<LinkDialog orphan={orphan} sponsor={sponsor} created={created} onClose={() => {}} />);
    expect(screen.queryByRole('button', { name: /Hantar emel berjenama/ })).toBeNull();
  });
});
