import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import GlobalSearch from './GlobalSearch.jsx';

afterEach(cleanup);
const sponsors = [{ id: 's1', name: 'AHMAD FAIZAL', phone: '012-3456710', email: 'a@example.com' }, { id: 's2', name: 'AHMAD ZAKI', phone: '', email: '' }];
const orphans = [{ id: 'AY-1', name: 'DANISH AHMAD', scCode: 'SC-1', sponsorId: 's1' }];
const setup = () => {
  const props = { open: true, onClose: vi.fn(), sponsors, orphans, onOpenSponsor: vi.fn(), onOpenOrphan: vi.fn() };
  render(<GlobalSearch {...props} />);
  return props;
};

describe('GlobalSearch', () => {
  it('renders nothing while closed', () => {
    render(<GlobalSearch open={false} onClose={() => {}} sponsors={sponsors} orphans={orphans} onOpenSponsor={() => {}} onOpenOrphan={() => {}} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('finds sponsors and children as you type and opens a sponsor with Enter', () => {
    const p = setup();
    const box = screen.getByLabelText('Cari penaja atau anak yatim');
    fireEvent.change(box, { target: { value: 'ahmad' } });
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(p.onOpenSponsor).toHaveBeenCalledWith(sponsors[0]);
    expect(p.onClose).toHaveBeenCalled();
  });
  it('moves with the arrow keys to a child', () => {
    const p = setup();
    const box = screen.getByLabelText('Cari penaja atau anak yatim');
    fireEvent.change(box, { target: { value: 'ahmad' } });
    fireEvent.keyDown(box, { key: 'ArrowDown' }); fireEvent.keyDown(box, { key: 'ArrowDown' });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(p.onOpenOrphan).toHaveBeenCalledWith(orphans[0]);
  });
  it('closes with Escape and explains an empty result', () => {
    const p = setup();
    const box = screen.getByLabelText('Cari penaja atau anak yatim');
    fireEvent.change(box, { target: { value: 'zzzzz' } });
    expect(screen.getByText(/Tiada hasil/)).toBeTruthy();
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(p.onClose).toHaveBeenCalled();
  });
});
