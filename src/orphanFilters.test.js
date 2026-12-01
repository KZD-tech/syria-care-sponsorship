import { describe, expect, it } from 'vitest';
import { canonicalMode, matchesPaidFilter, matchesPaymentFilter, modeLabel, monthPaid, paymentFilterOptions, typeLabel } from './orphanFilters';

const T = '2026-11-15';
const child = { sponsorId: 1, startDate: '2026-06-10', endDate: '2027-06-09', typeOfPayment: 'AUTOINFAQ', modeOfPayment: 'MONTHLY' };

describe('mod bayaran', () => {
  it('lists AutoInfaq and SI even when nobody uses them yet', () => {
    const { types, modes } = paymentFilterOptions([]);
    expect(types.map(t => t.label)).toEqual(['Manual', 'ONPAY', 'AutoInfaq', 'Arahan Tetap (SI)', 'Emel']);
    expect(modes.map(m => m.label)).toEqual(['Bulanan', '6 bulan', '12 bulan']);
  });
  it('keeps unknown payment types that exist in the data', () => {
    expect(paymentFilterOptions([{ typeOfPayment: 'GIRO' }]).types.map(t => t.value)).toContain('type:GIRO');
  });
  it('filters by payment type and by period', () => {
    expect(matchesPaymentFilter(child, 'type:AUTOINFAQ')).toBe(true);
    expect(matchesPaymentFilter({ ...child, typeOfPayment: 'si' }, 'type:SI')).toBe(true);
    expect(matchesPaymentFilter(child, 'type:SI')).toBe(false);
    expect(matchesPaymentFilter(child, 'mode:MONTHLY')).toBe(true);
    expect(matchesPaymentFilter(child, 'mode:6 MONTHS')).toBe(false);
    expect(matchesPaymentFilter(child, 'all')).toBe(true);
  });
  it('understands both spellings used in Syria Care lists', () => {
    expect(canonicalMode('BULANAN')).toBe('MONTHLY');
    expect(canonicalMode('6 BULAN')).toBe('6 MONTHS');
    expect(canonicalMode('12 BULAN')).toBe('1 YEAR');
    expect(canonicalMode('1 year')).toBe('1 YEAR');
    expect(canonicalMode('')).toBe('');
    expect(typeLabel('AUTOINFAQ')).toBe('AutoInfaq');
    expect(modeLabel('1 YEAR')).toBe('12 bulan');
  });
});

describe('bayaran bulan ini', () => {
  it('tells paid from unpaid and leaves out sponsorships that are not running or are Tabung Yatim', () => {
    expect(monthPaid({ ...child, lastPaymentDate: '2026-11-02' }, T)).toBe('paid');
    expect(monthPaid(child, T)).toBe('unpaid');
    expect(monthPaid({ ...child, sponsorId: null }, T)).toBe('none');
    expect(monthPaid({ ...child, status: 'tabung_yatim' }, T)).toBe('none');
    expect(matchesPaidFilter({ ...child, lastPaymentDate: '2026-11-02' }, 'paid', T)).toBe(true);
    expect(matchesPaidFilter(child, 'paid', T)).toBe(false);
    expect(matchesPaidFilter(child, 'unpaid', T)).toBe(true);
    expect(matchesPaidFilter({ ...child, sponsorId: null }, 'unpaid', T)).toBe(false);
  });
});
