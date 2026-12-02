import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { CALLBACK_FIELDS, CHANNELS, buildIntent, callbackChecksumOk, checksum, checksumString, klToIso, money, orderState, pickSuccess, safeEqual, ORDER, TOKEN } from '../supabase/functions/bayarcash/core.ts';

const SECRET = 'test-secret-key';
const reference = (fields, secret = SECRET) => createHmac('sha256', secret).update(Object.keys(fields).sort().map(k => String(fields[k]).trim()).join('|')).digest('hex');

describe('Bayarcash checksum', () => {
  it('sorts by field name, joins values with | and signs with HMAC-SHA256', async () => {
    const fields = { payment_channel: 1, order_number: 'SCP1', amount: '10.00', payer_name: 'Ali', payer_email: 'ali@example.com' };
    expect(checksumString(fields)).toBe('10.00|SCP1|ali@example.com|Ali|1');
    expect(await checksum(SECRET, fields)).toBe(reference(fields));
  });

  it('trims values before signing', () => {
    expect(checksumString({ b: ' 2 ', a: '1\n' })).toBe('1|2');
  });

  it('builds the payment intent with a checksum over the five documented fields', async () => {
    const body = await buildIntent({ portalKey: 'PK', channel: 1, orderNumber: 'SCP0123456789ABCD', amount: 900, payerName: 'Nur <b>Aina</b>', payerEmail: ' nur@example.com ', payerPhone: '012-345 6789', returnUrl: 'https://app/return', callbackUrl: 'https://fn/callback' }, SECRET);
    expect(body).toMatchObject({ payment_channel: 1, order_number: 'SCP0123456789ABCD', amount: '900.00', payer_name: 'Nur bAina/b', payer_email: 'nur@example.com', portal_key: 'PK', payer_telephone_number: '0123456789', return_url: 'https://app/return', callback_url: 'https://fn/callback' });
    expect(body.checksum).toBe(reference({ payment_channel: 1, order_number: 'SCP0123456789ABCD', amount: '900.00', payer_name: 'Nur bAina/b', payer_email: 'nur@example.com' }));
  });

  it('only opens FPX, DuitNow and cards', () => {
    expect([...CHANNELS]).toEqual([1, 5, 12]);
  });

  it('formats money with two decimals', () => {
    expect(money(300)).toBe('300.00');
    expect(money('10.5')).toBe('10.50');
  });

  it('compares in constant time and rejects different lengths', () => {
    expect(safeEqual('abc', 'abc')).toBe(true);
    expect(safeEqual('abc', 'abd')).toBe(false);
    expect(safeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('Bayarcash callback', () => {
  const callback = { record_type: 'transaction', transaction_id: 'trx_1', exchange_reference_number: 'EX1', exchange_transaction_id: 'EXT1', order_number: 'SCP0123456789ABCD', currency: 'MYR', amount: '900.00', payer_name: 'Ali', payer_email: 'ali@example.com', payer_bank_name: 'Maybank', status: '3', status_description: 'Approved', datetime: '2026-12-02 10:15:00' };

  it('accepts its own checksum and nothing else', async () => {
    const signed = { ...callback, checksum: reference(Object.fromEntries(CALLBACK_FIELDS.map(k => [k, callback[k]]))) };
    expect(await callbackChecksumOk(signed, SECRET)).toBe(true);
    expect(await callbackChecksumOk({ ...signed, amount: '1.00' }, SECRET)).toBe(false);
    expect(await callbackChecksumOk({ ...signed, checksum: '' }, SECRET)).toBe(false);
    expect(await callbackChecksumOk(signed, 'other-secret')).toBe(false);
  });
});

describe('order confirmation', () => {
  const tx = (o = {}) => ({ id: 't1', order_number: 'SCP1', amount: '900.00', status: 3, ...o });

  it('recognises a successful transaction with exactly the amount asked for', () => {
    expect(pickSuccess([tx()], 'SCP1', 900)?.id).toBe('t1');
    expect(orderState([tx()], 'SCP1', 900)).toBe('paid');
  });

  it('does not accept a different amount, another order, or an unsuccessful status', () => {
    expect(pickSuccess([tx({ amount: '1.00' })], 'SCP1', 900)).toBeNull();
    expect(orderState([tx({ order_number: 'SCP2' })], 'SCP1', 900)).toBe('none');
    expect(orderState([tx({ status: 2 })], 'SCP1', 900)).toBe('failed');
    expect(orderState([tx({ status: 4 })], 'SCP1', 900)).toBe('cancelled');
    expect(orderState([tx({ status: 1 })], 'SCP1', 900)).toBe('pending');
    expect(orderState([], 'SCP1', 900)).toBe('none');
  });

  it('a later success wins over an earlier failed attempt', () => {
    expect(orderState([tx({ id: 'a', status: 2 }), tx({ id: 'b' })], 'SCP1', 900)).toBe('paid');
  });

  it('reads Kuala Lumpur time without offset, and times that carry an offset', () => {
    expect(klToIso('2026-12-02 10:15:00')).toBe('2026-12-02T02:15:00.000Z');
    expect(klToIso('2026-12-02T02:15:00Z')).toBe('2026-12-02T02:15:00.000Z');
    expect(klToIso('nonsense', new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01T00:00:00.000Z');
  });

  it('knows what an order number and a link token look like', () => {
    expect(ORDER.test('SCP0123456789ABCD')).toBe(true);
    expect(ORDER.test('SCP123')).toBe(false);
    expect(TOKEN.test('a'.repeat(64))).toBe(true);
    expect(TOKEN.test('A'.repeat(64))).toBe(false);
  });
});
