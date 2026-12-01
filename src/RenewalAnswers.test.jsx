import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import RenewalAnswers from './RenewalAnswers.jsx';
import { mapRenewal } from './renewal';
import { buildTodayActions } from './todayActions';
import { buildTimeline } from './timeline';

afterEach(cleanup);
const T = '2026-12-20';
const sponsor = { id: 's1', name: 'Ahmad' };
const orphans = [{ id: 'AY-1', name: 'Danish', sponsorId: 's1', startDate: '2026-01-10', endDate: '2027-01-10', durationMonths: 12 }];
const row = (extra = {}) => ({ id: 'r1', sponsor_id: 's1', status: 'agreed', snapshot: { children: [{ id: 'o1', code: 'AY-1', name: 'Danish', end_date: '2027-01-10', auto_debit: true }] }, expires_at: '2027-01-10T00:00:00Z', created_at: '2026-12-01T00:00:00Z', responded_at: '2026-12-10T03:00:00Z', note: 'Sambung 12 bulan', ...extra });
const NOW = new Date('2026-12-20T00:00:00Z').getTime();

describe('RenewalAnswers', () => {
  it('shows nothing when the sponsor has no renewal link', () => {
    const { container } = render(<RenewalAnswers sponsor={sponsor} renewals={[]} orphans={orphans} onRenew={vi.fn()} onHandled={vi.fn()} />);
    expect(container.textContent).toBe('');
  });

  it('shows the answer and the note, and extends the sponsorship from the proposal', async () => {
    const onRenew = vi.fn().mockResolvedValue();
    render(<RenewalAnswers sponsor={sponsor} renewals={[mapRenewal(row())]} orphans={orphans} onRenew={onRenew} onHandled={vi.fn()} today={T} now={NOW} />);
    expect(screen.getByText('Bersetuju menyambung')).toBeTruthy();
    expect(screen.getByText(/Sambung 12 bulan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Lanjutkan tajaan/ }));
    const dialog = screen.getByRole('dialog', { name: 'Lanjutkan tajaan' });
    expect(within(dialog).getByLabelText('Tarikh mula Danish').value).toBe('2027-01-11'); // the day after the old end
    expect(within(dialog).getByText(/11 Januari 2028/)).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Tempoh Danish'), { target: { value: '6' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Lanjutkan 1 anak/ }));
    await waitFor(() => expect(onRenew).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), [{ code: 'AY-1', startDate: '2027-01-11', durationMonths: 6, endDate: '2027-07-11' }]));
  });

  it('tells staff to stop the automatic deduction when the sponsor declines, and lets them close it', async () => {
    const onHandled = vi.fn().mockResolvedValue();
    render(<RenewalAnswers sponsor={sponsor} renewals={[mapRenewal(row({ status: 'declined', note: null }))]} orphans={orphans} onRenew={vi.fn()} onHandled={onHandled} today={T} now={NOW} />);
    expect(screen.getByText(/Hentikan potongan/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Lanjutkan tajaan/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Tandakan selesai/ }));
    await waitFor(() => expect(onHandled).toHaveBeenCalled());
  });

  it('shows who dealt with it, and offers nothing more', () => {
    render(<RenewalAnswers sponsor={sponsor} renewals={[mapRenewal(row({ handled_at: '2026-12-12T00:00:00Z', handled_name: 'Hafiz' }))]} orphans={orphans} onRenew={vi.fn()} onHandled={vi.fn()} today={T} now={NOW} />);
    expect(screen.getByText(/Tajaan dilanjutkan oleh Hafiz/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Lanjutkan tajaan/ })).toBeNull();
  });

  it('keeps writing buttons from viewers and explains a link that expired unanswered', () => {
    const { unmount } = render(<RenewalAnswers sponsor={sponsor} renewals={[mapRenewal(row())]} orphans={orphans} canWrite={false} onRenew={vi.fn()} onHandled={vi.fn()} today={T} now={NOW} />);
    expect(screen.queryByRole('button', { name: /Lanjutkan tajaan/ })).toBeNull();
    unmount();
    render(<RenewalAnswers sponsor={sponsor} renewals={[mapRenewal(row({ status: 'sent', responded_at: null, note: null, expires_at: '2026-12-10T00:00:00Z' }))]} orphans={orphans} onRenew={vi.fn()} onHandled={vi.fn()} today={T} now={NOW} />);
    expect(screen.getByText('Pautan tamat tanpa jawapan')).toBeTruthy();
  });
});

describe('renewal answers elsewhere', () => {
  const sponsors = [{ id: 's1', name: 'Ahmad', phone: '012-3456789', monthly: 300 }];
  it('shows unhandled answers on Tindakan Hari Ini, and drops them once handled', () => {
    const open = [mapRenewal(row()), mapRenewal(row({ id: 'r2', sponsor_id: 's1', status: 'declined', responded_at: '2026-12-11T00:00:00Z' }))];
    const cards = buildTodayActions({ orphans, sponsors, payments: [], renewals: open, today: T });
    expect(cards.find(c => c.id === 'renewal-agreed').items[0]).toMatchObject({ name: 'Ahmad', detail: '1 anak' });
    expect(cards.find(c => c.id === 'renewal-declined')).toMatchObject({ tone: 'rose' }); // an automatic deduction is still running
    expect(cards.find(c => c.id === 'renewal-declined').items[0].detail).toBe('hentikan potongan');
    const done = open.map(r => ({ ...r, handledAt: '2026-12-12T00:00:00Z' }));
    expect(buildTodayActions({ orphans, sponsors, payments: [], renewals: done, today: T }).some(c => c.id.startsWith('renewal-'))).toBe(false);
  });
  it('puts the link, the answer and the follow-up on the timeline', () => {
    const items = buildTimeline({ sponsor, orphans, renewals: [mapRenewal(row({ handled_at: '2026-12-12T00:00:00Z', handled_name: 'Hafiz' }))] });
    expect(items.filter(i => i.kind === 'renewal').map(i => i.title).sort()).toEqual(['Pautan jawapan sambung tajaan dijana', 'Penaja bersetuju menyambung tajaan', 'Tajaan dilanjutkan']);
    expect(items.find(i => i.id === 'ren-a-r1').detail).toContain('Sambung 12 bulan');
  });
});
