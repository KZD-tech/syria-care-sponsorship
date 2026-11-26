import { describe, expect, it } from 'vitest';
import { actionLabel, boundsFor, categoryOf, describeEvent, detailText } from './activityLog';

describe('activity log text', () => {
  it('describes a payment with its codes and amount, never raw JSON', () => {
    const e = describeEvent({ id: 1, at: '2026-11-25T07:40:00Z', actor: 'u1', action: 'payment.create', row_id: 'p1', details: { orphan: 'AY-1001', month: '2026-11', amount: 300, proof: true } }, new Map([['u1', 'Nur Aminah']]));
    expect(e.actor).toBe('Nur Aminah');
    expect(e.title).toBe('Merekod bayaran');
    expect(e.detail).toBe('anak AY-1001, bulan 2026-11, RM 300, dengan bukti');
    expect(e.category).toBe('payment');
  });
  it('names unknown actors and missing actors safely', () => {
    expect(describeEvent({ id: 2, action: 'consent.signed', actor: null }).actor).toBe('Penaja');
    expect(describeEvent({ id: 4, action: 'payment.create', actor: null }).actor).toBe('Tanpa log masuk');
    expect(describeEvent({ id: 3, action: 'x.y', actor: 'zz' }, new Map()).actor).toBe('Pengguna lain');
  });
  it('falls back for actions it does not know', () => {
    expect(actionLabel('thing.happened')).toBe('thing.happened');
    expect(categoryOf('staff.update')).toBe('staff');
  });
  it('explains staff changes with role and status', () => {
    expect(detailText('staff.update', { role: 'staff', active: false })).toBe('peranan Admin, akaun dinyahaktifkan');
  });
});

describe('boundsFor', () => {
  it('uses Malaysia time and an exclusive end, including across a month end', () => {
    expect(boundsFor({ from: '2026-11-01', to: '2026-11-30' })).toEqual({ from: '2026-11-01T00:00:00+08:00', to: '2026-12-01T00:00:00+08:00' });
    expect(boundsFor({ from: '', to: '2026-12-31' })).toEqual({ from: null, to: '2027-01-01T00:00:00+08:00' });
    expect(boundsFor(null)).toEqual({ from: null, to: null });
  });
});
