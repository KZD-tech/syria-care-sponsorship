import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('./auth', () => ({
  sendLoginOtp: vi.fn(async () => ({ success: true, required: true, sent_to: 'ab***@x.com', minutes: 10 })),
  verifyLoginOtp: vi.fn(),
}));
import { sendLoginOtp, verifyLoginOtp } from './auth';
import OtpPage from './OtpPage.jsx';

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('OtpPage', () => {
  it('sends a code on open and shows where it went', async () => {
    render(<OtpPage onVerified={() => {}} onLogout={() => {}} />);
    expect(await screen.findByText(/ab\*\*\*@x\.com/)).toBeTruthy();
    expect(sendLoginOtp).toHaveBeenCalledTimes(1);
  });
  it('accepts only digits, verifies, and continues', async () => {
    verifyLoginOtp.mockResolvedValueOnce({ success: true });
    const done = vi.fn();
    render(<OtpPage onVerified={done} onLogout={() => {}} />);
    const input = await screen.findByLabelText('Kod pengesahan');
    fireEvent.change(input, { target: { value: '12ab34 56' } });
    expect(input.value).toBe('123456');
    fireEvent.click(screen.getByRole('button', { name: 'Sahkan' }));
    await waitFor(() => expect(done).toHaveBeenCalled());
    expect(verifyLoginOtp).toHaveBeenCalledWith('123456');
  });
  it('shows a wrong-code message and stays on the page', async () => {
    verifyLoginOtp.mockResolvedValueOnce({ success: false, error: 'Kod tidak betul.' });
    const done = vi.fn();
    render(<OtpPage onVerified={done} onLogout={() => {}} />);
    fireEvent.change(await screen.findByLabelText('Kod pengesahan'), { target: { value: '000000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sahkan' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/tidak betul/);
    expect(done).not.toHaveBeenCalled();
  });
  it('continues straight away when the server says OTP is not required', async () => {
    sendLoginOtp.mockResolvedValueOnce({ success: true, required: false });
    const done = vi.fn();
    render(<OtpPage onVerified={done} onLogout={() => {}} />);
    await waitFor(() => expect(done).toHaveBeenCalled());
  });
});
