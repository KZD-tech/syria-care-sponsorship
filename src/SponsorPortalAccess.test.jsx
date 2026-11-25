import { afterEach, describe, expect, it, vi } from 'vitest';

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SponsorPortalAccess from './SponsorPortalAccess.jsx';

afterEach(cleanup);
const sponsor = { id: 's1', name: 'Ahmad', email: 'a@example.com' };

describe('SponsorPortalAccess', () => {
  it('invites a sponsor that has no access yet', async () => {
    const act = vi.fn().mockResolvedValue({ ok: true });
    const load = vi.fn().mockResolvedValueOnce({ linked: false }).mockResolvedValue({ linked: true, invitedAt: '2026-11-25T00:00:00Z' });
    const onNotify = vi.fn();
    render(<SponsorPortalAccess sponsor={sponsor} onNotify={onNotify} load={load} act={act} />);
    fireEvent.click(await screen.findByRole('button', { name: /Jemput ke portal/ }));
    expect(act).toHaveBeenCalledWith('invite', 's1');
    await waitFor(() => expect(onNotify).toHaveBeenCalled());
    expect(await screen.findByText('Dijemput')).toBeTruthy();
  });

  it('asks for an email first and offers no invite without one', async () => {
    render(<SponsorPortalAccess sponsor={{ ...sponsor, email: '' }} load={vi.fn().mockResolvedValue({ linked: false })} act={vi.fn()} />);
    await screen.findByText('Belum dijemput');
    expect(screen.getByText(/Tambah emel penaja/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Jemput/ })).toBeNull();
  });

  it('shows the server message when the invitation fails', async () => {
    const act = vi.fn().mockRejectedValue(new Error('Emel ini milik akaun staf. Gunakan emel lain untuk penaja.'));
    render(<SponsorPortalAccess sponsor={sponsor} load={vi.fn().mockResolvedValue({ linked: false })} act={act} />);
    fireEvent.click(await screen.findByRole('button', { name: /Jemput ke portal/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/akaun staf/));
  });
});
