import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import Reminders from './Reminders.jsx';

afterEach(cleanup);
const T = '2026-11-15';
const sponsors = [
  { id: 1, name: 'Ahmad', phone: '012-3456789', email: 'a@example.com', monthly: 300 },
  { id: 2, name: 'Siti', phone: '011-2233445', email: '', monthly: 300 },
  { id: 3, name: 'Tanpa Telefon', phone: '', email: 'x@example.com', monthly: 300 },
];
const kid = (id, name, sponsorId, extra = {}) => ({ id, name, sponsorId, startDate: '2026-06-10', endDate: '2027-06-09', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL', ...extra });
const orphans = [
  kid('AY-1', 'Danish', 1, { lastPaymentDate: '2026-11-02' }),            // paid this month
  kid('AY-2', 'Huda', 2),                                                  // unpaid this month
  kid('AY-3', 'Yusuf', 3),                                                 // unpaid, sponsor has no phone
  kid('AY-4', 'Zain', 2, { endDate: '2027-01-10', typeOfPayment: 'AUTOINFAQ', lastPaymentDate: '2026-11-03' }), // contract ending, AutoInfaq
];
const setup = (props = {}) => { const onSent = vi.fn(); render(<Reminders orphans={orphans} sponsors={sponsors} payments={[]} onSent={onSent} onPay={() => {}} today={T} {...props} />); return { onSent }; };

describe('Peringatan', () => {
  it('shows who has not paid by default, with the AutoInfaq contract flagged', () => {
    setup();
    expect(screen.getByText('Huda')).toBeTruthy();
    expect(screen.getByText('Yusuf')).toBeTruthy();
    expect(screen.queryByText('Danish')).toBeNull(); // paid, hidden from "Belum bayar"
    expect(screen.getByText('AutoInfaq')).toBeTruthy();
  });

  it('can show those who have paid, and only contracts about to end', () => {
    setup();
    fireEvent.click(within(screen.getByLabelText('Status bayaran')).getByRole('button', { name: 'Sudah bayar' }));
    expect(screen.getByText('Danish')).toBeTruthy();
    expect(screen.queryByText('Huda')).toBeNull();
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    expect(screen.getByText('Zain')).toBeTruthy();
    expect(screen.queryByText('Danish')).toBeNull();
  });

  it('reminds everyone one by one, skipping sponsors without a phone', () => {
    const { onSent } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Ingatkan semua \(1\)/ })); // Ahmad has paid and Tanpa Telefon has no number, so only Siti is in the queue
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Penaja 1 daripada 1/)).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: /Buka WhatsApp/ });
    expect(link.getAttribute('href')).toContain('wa.me/');
    fireEvent.click(link);
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ sponsor: expect.objectContaining({ name: 'Siti' }) }), 'whatsapp');
    expect(within(dialog).getByText(/dibuka di WhatsApp/)).toBeTruthy();
  });
});
