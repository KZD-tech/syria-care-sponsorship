// Filters and labels for the Anak Yatim list: payment type (kaedah), payment period (tempoh) and this month's payment state.
import { getPaymentStatus } from './reminders';
import { TODAY } from './domain';

const TYPE_LABELS = { MANUAL: 'Manual', ONPAY: 'ONPAY', AUTOINFAQ: 'AutoInfaq', SI: 'Arahan Tetap (SI)', EMAIL: 'Emel' };
const MODE_LABELS = { MONTHLY: 'Bulanan', '6 MONTHS': '6 bulan', '1 YEAR': '12 bulan' };
const TYPE_ORDER = ['MANUAL', 'ONPAY', 'AUTOINFAQ', 'SI', 'EMAIL'];
const MODE_ORDER = ['MONTHLY', '6 MONTHS', '1 YEAR'];

const up = v => String(v || '').trim().toUpperCase();
/**
 * Syria Care's lists write the payment period both ways ('MONTHLY' or 'BULANAN', '6 MONTHS' or '6 BULAN', '1 YEAR' or '12 BULAN').
 * The system stores one spelling so that filters, labels and the 6/12 month contract length always agree.
 */
export function canonicalMode(value) {
  const v = up(value).replace(/\s+/g, ' ');
  if (['MONTHLY', 'BULANAN', '1 BULAN', '1 MONTH'].includes(v)) return 'MONTHLY';
  if (['6 MONTHS', '6 BULAN', '6 MONTH'].includes(v)) return '6 MONTHS';
  if (['1 YEAR', '12 BULAN', '12 MONTHS', '1 TAHUN', 'TAHUNAN'].includes(v)) return '1 YEAR';
  return v;
}

export const typeLabel = value => TYPE_LABELS[up(value)] || String(value || '').trim();
export const modeLabel = value => MODE_LABELS[up(value)] || String(value || '').trim();

/** Options for the "Mod bayaran" filter: payment type (incl. AutoInfaq and SI) and payment period, always listed even when no child uses them yet. */
export function paymentFilterOptions(orphans = []) {
  const extra = (order, field) => [...new Set(orphans.map(o => up(o[field])).filter(v => v && !order.includes(v)))].sort();
  return {
    types: [...TYPE_ORDER, ...extra(TYPE_ORDER, 'typeOfPayment')].map(v => ({ value: `type:${v}`, label: typeLabel(v) })),
    modes: [...MODE_ORDER, ...extra(MODE_ORDER, 'modeOfPayment')].map(v => ({ value: `mode:${v}`, label: modeLabel(v) })),
  };
}

/** value: 'all' | 'type:AUTOINFAQ' | 'mode:MONTHLY' */
export function matchesPaymentFilter(orphan, value) {
  if (!value || value === 'all') return true;
  const [kind, wanted] = value.split(':');
  return kind === 'type' ? up(orphan.typeOfPayment) === wanted : up(orphan.modeOfPayment) === wanted;
}

/** Whether the current month of the sponsorship is paid: 'paid' | 'unpaid' | 'none' (no running sponsorship, or funded by Tabung Yatim). */
export function monthPaid(orphan, today = TODAY) {
  const state = getPaymentStatus(orphan, today);
  return state === 'paid' ? 'paid' : state === 'none' ? 'none' : 'unpaid';
}

/** value: 'all' | 'paid' | 'unpaid' */
export function matchesPaidFilter(orphan, value, today = TODAY) {
  if (!value || value === 'all') return true;
  return monthPaid(orphan, today) === value;
}
