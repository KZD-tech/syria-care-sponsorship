import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { MANDATE_ORDER, MANDATE_REASON, buildMandate, mandateState, payerId, tomorrowKl, txMandateId, txOutcome } from '../supabase/functions/bayarcash/core.ts';

const SECRET = 'test-secret-key';
const sign = fields => createHmac('sha256', SECRET).update(Object.keys(fields).sort().map(k => String(fields[k]).trim()).join('|')).digest('hex');

describe('Direct Debit helpers', () => {
  it('accepts a 12 digit IC (with or without dashes) and a passport, nothing else', () => {
    expect(payerId(1, '900101-14-5678')).toEqual({ type: 1, id: '900101145678' });
    expect(payerId(undefined, '900101145678')).toEqual({ type: 1, id: '900101145678' });
    expect(payerId(1, '12345')).toBeNull();
    expect(payerId(1, '')).toBeNull();
    expect(payerId(3, 'a1234567')).toEqual({ type: 3, id: 'A1234567' });
    expect(payerId(3, 'A12')).toBeNull();
    expect(payerId(3, 'A123 4567; drop')).toBeNull();
  });

  it('builds a monthly mandate with the documented required fields and a checksum over the sample fields', async () => {
    const body = await buildMandate({ portalKey: 'PK', orderNumber: 'SCD0123456789ABCD', amount: 450, payerName: 'Nur <b>Aina</b>', payerEmail: ' nur@example.com ', payerPhone: '012-345 6789', idType: 1, idNumber: '900101145678', effectiveDate: '2026-12-04', returnUrl: 'https://app.example/bayar/mandat?order=SCD0123456789ABCD' }, SECRET);
    expect(body).toMatchObject({
      portal_key: 'PK', order_number: 'SCD0123456789ABCD', amount: '450.00', payer_name: 'Nur bAina/b', payer_email: 'nur@example.com', payer_telephone_number: '0123456789',
      payer_id_type: 1, payer_id: '900101145678', frequency_mode: 'MT', max_frequency: 9, application_reason: MANDATE_REASON, effective_date: '2026-12-04',
    });
    expect(body.return_url).toContain('/bayar/mandat?order=SCD0123456789ABCD');
    expect(body.checksum).toBe(sign({ order_number: 'SCD0123456789ABCD', amount: '450.00', payer_name: 'Nur bAina/b', payer_email: 'nur@example.com', payer_telephone_number: '0123456789', payer_id_type: 1, payer_id: '900101145678', frequency_mode: 'MT', application_reason: MANDATE_REASON }));
  });

  it('never calls an unknown or negative status active', () => {
    expect(mandateState({ status_description: 'Active' })).toBe('active');
    expect(mandateState({ status: 'approved' })).toBe('active');
    expect(mandateState({ status_description: 'Inactive' })).toBe('ended');
    expect(mandateState({ status: 'Terminated' })).toBe('ended');
    expect(mandateState({ approval_status: 'Rejected by bank' })).toBe('ended');
    expect(mandateState({ status: 3 })).toBe('unknown');
    expect(mandateState({})).toBe('unknown');
    expect(mandateState(null)).toBe('unknown');
  });

  it('classifies a deduction by Bayarcash status code', () => {
    expect(txOutcome(3)).toBe('success');
    expect(txOutcome('3')).toBe('success');
    expect([2, 4, 5].map(txOutcome)).toEqual(['failed', 'failed', 'failed']);
    expect([0, 1, 6, 7, 8, undefined].map(txOutcome)).toEqual(['pending', 'pending', 'pending', 'pending', 'pending', 'pending']);
  });

  it('reads the mandate a transaction belongs to, however it is written', () => {
    expect(txMandateId({ mandate_id: 'mnd_1' })).toBe('mnd_1');
    expect(txMandateId({ mandate: { id: 'mnd_2' } })).toBe('mnd_2');
    expect(txMandateId({ mandate: 'mnd_3' })).toBe('mnd_3');
    expect(txMandateId({})).toBe('');
  });

  it('starts tomorrow in Kuala Lumpur and recognises its order numbers', () => {
    expect(tomorrowKl(new Date('2026-12-03T17:00:00Z'))).toBe('2026-12-05'); // already 4 Dec in KL
    expect(tomorrowKl(new Date('2026-12-03T08:00:00Z'))).toBe('2026-12-04');
    expect(MANDATE_ORDER.test('SCD0123456789ABCD')).toBe(true);
    expect(MANDATE_ORDER.test('SCP0123456789ABCD')).toBe(false);
  });
});
