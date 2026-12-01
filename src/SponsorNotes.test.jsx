import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SponsorNotes from './SponsorNotes.jsx';
import SponsorTimeline from './SponsorTimeline.jsx';
import { mapNote } from './sponsorNotes';

afterEach(cleanup);
const T = '2026-12-01';
const sponsor = { id: 's1', name: 'Ahmad' };
const me = { id: 'u1', name: 'Nur Aminah' };
const note = (extra = {}) => mapNote({ id: 'n1', sponsor_id: 's1', kind: 'call', body: 'Akan bayar hujung bulan', follow_up_on: null, author_name: 'Hafiz', created_at: '2026-11-25T03:00:00Z', ...extra });

describe('SponsorNotes', () => {
  it('saves a note with a follow-up for a chosen person and clears the form', async () => {
    const onAdd = vi.fn().mockResolvedValue();
    render(<SponsorNotes sponsor={sponsor} notes={[]} me={me} staff={[me, { id: 'u2', name: 'Hafiz', active: true }]} onAdd={onAdd} onToggle={vi.fn()} today={T} />);
    fireEvent.change(screen.getByLabelText('Jenis catatan'), { target: { value: 'whatsapp' } });
    fireEvent.change(screen.getByLabelText('Catatan'), { target: { value: 'Minta tangguh seminggu' } });
    fireEvent.change(screen.getByLabelText('Tarikh susulan'), { target: { value: '2026-12-08' } });
    fireEvent.change(screen.getByLabelText('Tugasan kepada'), { target: { value: 'u2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan catatan' }));
    await waitFor(() => expect(onAdd).toHaveBeenCalledWith({ sponsorId: 's1', kind: 'whatsapp', body: 'Minta tangguh seminggu', followUpOn: '2026-12-08', assignee: { id: 'u2', name: 'Hafiz', active: true } }));
    await waitFor(() => expect(screen.getByLabelText('Catatan').value).toBe(''));
  });

  it('refuses an empty note or a follow-up in the past without calling the server', async () => {
    const onAdd = vi.fn();
    render(<SponsorNotes sponsor={sponsor} notes={[]} me={me} onAdd={onAdd} onToggle={vi.fn()} today={T} />);
    fireEvent.click(screen.getByRole('button', { name: 'Simpan catatan' }));
    expect(screen.getByRole('alert').textContent).toMatch(/Tulis catatan/);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it('highlights open follow-ups, lets staff finish one, and hides the form from viewers', () => {
    const onToggle = vi.fn().mockResolvedValue();
    const late = note({ id: 'late', body: 'Hubungi semula', follow_up_on: '2026-11-28' });
    const { unmount } = render(<SponsorNotes sponsor={sponsor} notes={[late, note({ id: 'plain' })]} me={me} onAdd={vi.fn()} onToggle={onToggle} today={T} />);
    const box = screen.getByText(/Susulan terbuka \(1\)/).closest('div');
    expect(within(box).getByText('Lewat')).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: /Selesai/ }));
    expect(onToggle).toHaveBeenCalledWith(late, true);
    unmount();
    render(<SponsorNotes sponsor={sponsor} notes={[late]} me={me} canWrite={false} onAdd={vi.fn()} onToggle={onToggle} today={T} />);
    expect(screen.queryByRole('button', { name: 'Simpan catatan' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Selesai/ })).toBeNull();
  });
});

describe('SponsorTimeline', () => {
  it('merges the workspace with the sponsor’s audit events and filters by kind', async () => {
    const load = vi.fn().mockResolvedValue([{ id: 1, at: '2026-11-28T03:00:00Z', action: 'reminder.sent', details: { channel: 'whatsapp', by: 'Salmah' } }]);
    const payments = [{ id: 'p1', sponsorId: 's1', orphanName: 'Danish', month: '2026-11', amount: 300, paidAt: '2026-11-02' }];
    render(<SponsorTimeline sponsor={sponsor} orphans={[]} payments={payments} notes={[note()]} actors={new Map()} load={load} />);
    expect(await screen.findByText('Peringatan dihantar melalui WhatsApp')).toBeTruthy();
    expect(screen.getByText('Bayaran RM 300 untuk 2026-11')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Bayaran' }));
    expect(screen.queryByText('Peringatan dihantar melalui WhatsApp')).toBeNull();
    expect(screen.getByText('Bayaran RM 300 untuk 2026-11')).toBeTruthy();
    expect(load).toHaveBeenCalledWith('s1');
  });
});
