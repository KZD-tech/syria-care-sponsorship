import { describe, expect, it } from 'vitest';
import { getConsentStatus, consentEmail, validateSignature } from './consent';

const orphan = { name: 'Danish', sponsorId: 1, durationMonths: 6 };
const sponsor = { name: 'Ahmad', email: 'ahmad@contoh.my' };

describe('surat persetujuan dan tandatangan digital', () => {
  it('mengurus status draf, menunggu tandatangan dan selesai', () => {
    expect(getConsentStatus(orphan)).toBe('draft');
    expect(getConsentStatus({ ...orphan, consent: { emailStatus: 'sent' } })).toBe('pending');
    expect(getConsentStatus({ ...orphan, consent: { signedAt: '2026-11-15T10:00:00' } })).toBe('signed');
    expect(getConsentStatus({ ...orphan, sponsorId: null })).toBe('not_assigned');
  });
  it('menjana emel kepada penaja yang betul', () => {
    expect(consentEmail(orphan, sponsor).to).toBe('ahmad@contoh.my');
    expect(consentEmail(orphan, sponsor).subject).toContain('Danish');
  });
  it('memerlukan persetujuan, tandatangan dan nama', () => {
    expect(validateSignature({ consent: false, signature: '', name: '' })).toMatch(/persetujuan/);
    expect(validateSignature({ consent: true, signature: 'data:image/png;base64,abc', name: 'Ahmad' })).toBe('');
  });
});
