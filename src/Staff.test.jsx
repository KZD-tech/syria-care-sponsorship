import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StaffCenter, StaffForm } from './Staff.jsx';

afterEach(cleanup);
const boss = { id: 'u1', name: 'Nur Aminah', email: 'aminah@example.com', role: 'super_admin', active: true, accepted: true };
const invited = { id: 'u2', name: 'Hafiz', email: 'hafiz@example.com', role: 'admin', active: true, accepted: false };
const active = { id: 'u3', name: 'Salmah', email: 'salmah@example.com', role: 'admin', active: true, accepted: true };

describe('StaffCenter', () => {
  it('shows emails and offers the right re-send action', () => {
    const onResend = vi.fn();
    render(<StaffCenter staffList={[boss, invited, active]} currentUser={boss} onAdd={() => {}} onEdit={() => {}} onToggle={() => {}} onResend={onResend} />);
    expect(screen.getByText('hafiz@example.com')).toBeTruthy();
    expect(screen.getByText('Jemputan belum diterima')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hantar semula jemputan/ }));
    expect(onResend).toHaveBeenCalledWith(invited);
    fireEvent.click(screen.getByRole('button', { name: /Set semula kata laluan/ }));
    expect(onResend).toHaveBeenCalledWith(active);
  });

  it('hides management buttons from non super admins and has no demo "open as staff" button', () => {
    render(<StaffCenter staffList={[boss, active]} currentUser={{ ...active, role: 'admin' }} onAdd={() => {}} onEdit={() => {}} onToggle={() => {}} onResend={() => {}} />);
    expect(screen.queryByRole('button', { name: /Tambah Staf/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Set semula kata laluan/ })).toBeNull();
    expect(screen.queryByText(/Buka Sebagai Staf/)).toBeNull();
  });
});

describe('StaffCenter remove', () => {
  it('asks first, then removes someone else (never yourself)', () => {
    const onRemove = vi.fn();
    const me = { id: 'u1', name: 'Boss', role: 'super_admin', active: true, email: 'b@x.com' };
    const other = { id: 'u2', name: 'Nur', role: 'viewer', active: true, email: 'n@x.com', accepted: true };
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<StaffCenter staffList={[me, other]} currentUser={me} onAdd={() => {}} onEdit={() => {}} onToggle={() => {}} onRemove={onRemove} />);
    expect(screen.getAllByRole('button', { name: /Padam staf/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Padam staf Nur' }));
    expect(onRemove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Padam staf Nur' }));
    expect(onRemove).toHaveBeenCalledWith(other);
  });
});

describe('StaffForm', () => {
  it('submits a new invitation with a valid email and keeps the email read-only when editing', () => {
    const onSave = vi.fn();
    const { unmount } = render(<StaffForm staffList={[boss]} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Nama staf'), { target: { value: 'Aina' } });
    fireEvent.change(screen.getByLabelText('Emel staf'), { target: { value: 'aina@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah Staf/ }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ name: 'Aina', email: 'aina@example.com', role: 'admin' }));
    unmount();
    render(<StaffForm staff={active} staffList={[boss, active]} onSave={() => {}} onClose={() => {}} />);
    expect(screen.getByLabelText('Emel staf').readOnly).toBe(true);
  });

  it('refuses an email that is already on the team', () => {
    const onSave = vi.fn();
    render(<StaffForm staffList={[boss]} onSave={onSave} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Nama staf'), { target: { value: 'Lain' } });
    fireEvent.change(screen.getByLabelText('Emel staf'), { target: { value: 'AMINAH@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /Tambah Staf/ }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/telah digunakan/);
  });
});
