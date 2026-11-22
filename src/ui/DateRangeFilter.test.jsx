import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import DateRangeFilter from './DateRangeFilter.jsx';
import { ALL_DATES } from '../dateRange';

afterEach(cleanup);
const T = '2026-11-18';

function Harness({ spy }) {
  const [value, setValue] = useState(ALL_DATES);
  return <DateRangeFilter label="Tarikh bayaran" value={value} today={T} onChange={v => { spy(v); setValue(v); }} />;
}
const open = () => fireEvent.click(screen.getByRole('button', { name: /Tarikh bayaran: / }));

describe('penapis julat tarikh', () => {
  it('tunjuk senarai julat pantas dan julat sendiri', () => {
    render(<Harness spy={vi.fn()} />);
    open();
    const dialog = screen.getByRole('dialog');
    ['Semua tarikh', 'Hari ini', 'Semalam', '7 hari lepas', '30 hari lepas', 'Bulan ini', 'Bulan lepas', '3 bulan lepas', 'Tahun ini', '12 bulan lepas']
      .forEach(label => expect(within(dialog).getByRole('option', { name: label })).toBeTruthy());
    expect(within(dialog).getByText('Julat sendiri')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Terapkan' })).toBeTruthy();
  });

  it('pilih julat pantas terus menerapkan dan menutup panel', () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    open();
    fireEvent.click(screen.getByRole('option', { name: '7 hari lepas' }));
    expect(spy).toHaveBeenCalledWith({ preset: 'last7', from: '', to: '' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Tarikh bayaran: 7 hari lepas' })).toBeTruthy();
  });

  it('julat sendiri: terapkan, dan ralat bila Dari selepas Hingga', () => {
    const spy = vi.fn();
    render(<Harness spy={spy} />);
    open();
    fireEvent.change(screen.getByLabelText('Tarikh bayaran dari'), { target: { value: '2026-11-20' } });
    fireEvent.change(screen.getByLabelText('Tarikh bayaran hingga'), { target: { value: '2026-11-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan' }));
    expect(screen.getByRole('alert').textContent).toMatch(/mesti sebelum/);
    expect(spy).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Tarikh bayaran dari'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('Tarikh bayaran hingga'), { target: { value: '2026-11-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan' }));
    expect(spy).toHaveBeenCalledWith({ preset: 'custom', from: '2026-11-01', to: '2026-11-15' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Kosongkan kembali ke semua tarikh; Escape dan klik luar menutup', () => {
    const spy = vi.fn();
    render(<div><Harness spy={spy} /><p>luar</p></div>);
    open(); fireEvent.click(screen.getByRole('option', { name: 'Bulan ini' }));
    open(); fireEvent.click(screen.getByRole('button', { name: 'Kosongkan' }));
    expect(spy).toHaveBeenLastCalledWith(ALL_DATES);
    open(); fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    open(); fireEvent.mouseDown(screen.getByText('luar'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
