import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PayPage, { PayResultPage } from './PayPage.jsx';

const flag = vi.hoisted(() => ({ oneOff: true }));
vi.mock('./payApi', () => ({ viewPay: vi.fn(), startPayment: vi.fn(), paymentStatus: vi.fn(), onlinePaymentsEnabled: () => true, oneOffEnabled: () => flag.oneOff, startDebit: vi.fn(), debitStatus: vi.fn() }));
import { paymentStatus, startPayment, viewPay } from './payApi';

const token = 'c'.repeat(64);
const view = (extra = {}) => ({ status: 'ok', sponsor: { name: 'Ahmad Faizal' }, due: [
  { orphan_id: 'o1', code: 'AY-1', name: 'Danish', ym: '2026-10', amount: 300, overdue: true },
  { orphan_id: 'o1', code: 'AY-1', name: 'Danish', ym: '2026-11', amount: 300, overdue: false },
], ...extra });
const assign = vi.fn();

beforeEach(() => { Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign } }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('PayPage', () => {
  it('lists the months owed, all chosen, with the total on the button', async () => {
    viewPay.mockResolvedValue(view());
    render(<PayPage token={token} />);
    expect(await screen.findByText('Bayar tajaan')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Bayar RM 600/ })).toBeTruthy();
    expect(screen.getByText('Tertunggak')).toBeTruthy();
  });

  it('recalculates when a month is unticked and sends only the chosen months and channel', async () => {
    viewPay.mockResolvedValue(view());
    startPayment.mockResolvedValue({ url: 'https://console.bayar.cash/payment-intent/pi_1' });
    render(<PayPage token={token} />);
    fireEvent.click(await screen.findByLabelText('Danish Oktober 2026'));
    fireEvent.click(screen.getByRole('radio', { name: 'DuitNow' }));
    const button = screen.getByRole('button', { name: /Bayar RM 300/ });
    fireEvent.click(button);
    await waitFor(() => expect(startPayment).toHaveBeenCalledWith({ via: 'link', token, items: [{ orphan_id: 'o1', ym: '2026-11' }], channel: 5 }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://console.bayar.cash/payment-intent/pi_1'));
  });

  it('shows the server message when payment cannot start, and stays usable', async () => {
    viewPay.mockResolvedValue(view());
    startPayment.mockRejectedValue(new Error('Tiada emel penaja yang sah.'));
    render(<PayPage token={token} />);
    fireEvent.click(await screen.findByRole('button', { name: /Bayar RM 600/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Tiada emel penaja yang sah.');
    expect(screen.getByRole('button', { name: /Bayar RM 600/ }).disabled).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });

  it('says so when nothing is owed, and for links that are invalid, expired or replaced', async () => {
    viewPay.mockResolvedValue(view({ due: [] }));
    const { unmount } = render(<PayPage token={token} />);
    expect(await screen.findByText('Tiada bayaran tertunggak')).toBeTruthy();
    unmount();
    for (const [status, title] of [['expired', 'Pautan telah tamat tempoh'], ['revoked', 'Pautan telah diganti'], ['invalid', 'Pautan tidak sah']]) {
      viewPay.mockResolvedValue({ status });
      const r = render(<PayPage token={token} />);
      expect(await screen.findByText(title)).toBeTruthy();
      r.unmount();
    }
  });

  it('a malformed link never calls the server', () => {
    render(<PayPage token="" />);
    expect(screen.getByText('Pautan tidak sah')).toBeTruthy();
    expect(viewPay).not.toHaveBeenCalled();
  });
});

describe('PayResultPage', () => {
  it('confirms a paid order with the amount', async () => {
    paymentStatus.mockResolvedValue({ status: 'paid', amount: 600 });
    render(<PayResultPage order="SCP0123456789ABCD" />);
    expect(await screen.findByText('Bayaran diterima')).toBeTruthy();
    expect(screen.getByText(/RM 600/)).toBeTruthy();
    expect(paymentStatus).toHaveBeenCalledWith('SCP0123456789ABCD');
  });

  it('tells the payer nothing was recorded when the payment failed', async () => {
    paymentStatus.mockResolvedValue({ status: 'failed' });
    render(<PayResultPage order="SCP0123456789ABCD" />);
    expect(await screen.findByText('Bayaran tidak berjaya')).toBeTruthy();
  });

  it('keeps asking while the bank is still processing', async () => {
    vi.useFakeTimers();
    paymentStatus.mockResolvedValueOnce({ status: 'pending' }).mockResolvedValueOnce({ status: 'paid', amount: 300 });
    render(<PayResultPage order="SCP0123456789ABCD" />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(screen.getByText('Menunggu pengesahan bank')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(screen.getByText('Bayaran diterima')).toBeTruthy();
    vi.useRealTimers();
  });

  it('does not call the server for a missing order', () => {
    render(<PayResultPage order="" />);
    expect(screen.getByText('Pesanan tidak dijumpai')).toBeTruthy();
    expect(paymentStatus).not.toHaveBeenCalled();
  });
});


describe('PayPage with one-off payments switched off', () => {
  it('offers only the Direct Debit card', async () => {
    flag.oneOff = false;
    viewPay.mockResolvedValue(view({ debit: { amount: 300, has_id: true, children: [{ name: 'Danish', code: 'AY-1', amount: 300 }], mandate: null } }));
    render(<PayPage token={token} />);
    expect(await screen.findByRole('button', { name: 'Daftar' })).toBeTruthy();
    expect(screen.queryByRole('radiogroup', { name: 'Kaedah bayaran' })).toBeNull();
    flag.oneOff = true;
  });
});
