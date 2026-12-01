import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import FilterDisclosure from './FilterDisclosure.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import ProfileTabs from './ProfileTabs.jsx';

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe('FilterDisclosure', () => {
  it('stays closed, shows each active filter as a chip, and clears one from its x', () => {
    const onClear = vi.fn();
    render(<FilterDisclosure storageKey="t.open" chips={[{ id: 'ngo', label: 'NGO: EMAAR', onClear }]}><select aria-label="Tapis NGO" /></FilterDisclosure>);
    expect(screen.getByText('NGO: EMAAR')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lagi penapis/ }).getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Buang penapis NGO: EMAAR' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
  it('opens on request and remembers it for the session', () => {
    const { unmount } = render(<FilterDisclosure storageKey="t.open"><span>isi</span></FilterDisclosure>);
    fireEvent.click(screen.getByRole('button', { name: /Lagi penapis/ }));
    unmount();
    render(<FilterDisclosure storageKey="t.open"><span>isi</span></FilterDisclosure>);
    expect(screen.getByRole('button', { name: /Lagi penapis/ }).getAttribute('aria-expanded')).toBe('true');
  });
});

describe('ConfirmDialog', () => {
  it('focuses the safe choice, confirms, cancels and closes with Esc', () => {
    const onConfirm = vi.fn(); const onCancel = vi.fn();
    render(<ConfirmDialog title="Padam X?" message="Tidak boleh dibatalkan." confirmLabel="Padam" tone="danger" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(document.activeElement.textContent).toBe('Batal');
    fireEvent.click(screen.getByRole('button', { name: 'Padam' }));
    expect(onConfirm).toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('ProfileTabs', () => {
  it('marks the current tab, shows badges and reports a change', () => {
    const onChange = vi.fn();
    render(<ProfileTabs tabs={[{ id: 'a', label: 'Ringkasan' }, { id: 'b', label: 'Catatan', badge: 2, alert: true }]} value="a" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: 'Ringkasan' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: /Catatan/ }));
    expect(onChange).toHaveBeenCalledWith('b');
    expect(screen.getByText('2')).toBeTruthy();
  });
});
