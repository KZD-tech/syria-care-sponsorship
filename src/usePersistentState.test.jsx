import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { usePersistentState } from './usePersistentState';

function Probe({ id = 'a' }) {
  const [value, setValue] = usePersistentState(`probe.${id}`, { q: '' });
  return <input aria-label="q" value={value.q} onChange={e => setValue({ q: e.target.value })} />;
}

beforeEach(() => sessionStorage.clear());
afterEach(cleanup);

describe('usePersistentState', () => {
  it('keeps what was typed when the page is left and opened again', () => {
    const { unmount } = render(<Probe />);
    fireEvent.change(screen.getByLabelText('q'), { target: { value: 'ahmad' } });
    unmount();
    render(<Probe />);
    expect(screen.getByLabelText('q').value).toBe('ahmad');
  });
  it('keeps separate lists apart', () => {
    const { unmount } = render(<Probe id="x" />);
    fireEvent.change(screen.getByLabelText('q'), { target: { value: 'x-value' } });
    unmount();
    render(<Probe id="y" />);
    expect(screen.getByLabelText('q').value).toBe('');
  });
  it('still works when storage throws', () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => { throw new Error('blocked'); };
    try { render(<Probe />); expect(screen.getByLabelText('q').value).toBe(''); } finally { Storage.prototype.getItem = original; }
  });
});
