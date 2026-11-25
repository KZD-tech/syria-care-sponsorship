import { describe, expect, it } from 'vitest';
import { activeConsent, attachConsents, consentLink, consentMessage, consentSnapshot, consentStatus, mapConsent, signedConsent, validateSignature } from './consent';
import { amountLabel, sponsorTerms } from './consentTerms';
import { signTokenFrom } from './router';

// Synthetic data only.
const TOKEN = 'a'.repeat(64);
const NOW = new Date('2026-11-25T10:00:00Z').getTime();

describe('status persetujuan digital', () => {
  it('menterjemah rekod permintaan kepada status', () => {
    expect(consentStatus(undefined, NOW)).toBe('none');
    expect(consentStatus({ status: 'sent', expiresAt: '2026-12-01T00:00:00Z' }, NOW)).toBe('pending');
    expect(consentStatus({ status: 'sent', expiresAt: '2026-11-25T09:59:59Z' }, NOW)).toBe('expired');
    expect(consentStatus({ status: 'signed', expiresAt: '2026-11-01T00:00:00Z' }, NOW)).toBe('signed');
    expect(consentStatus({ status: 'revoked', expiresAt: '2026-12-01T00:00:00Z' }, NOW)).toBe('revoked');
  });

  it('rekod penaja lama tidak dikira untuk penaja baharu, tetapi sejarah kekal', () => {
    const orphans = [{ dbId: 'o1', sponsorId: 's-baru' }];
    attachConsents(orphans, [
      { id: 'r1', orphan_id: 'o1', sponsor_id: 's-lama', status: 'signed', expires_at: 'x', created_at: '2026-10-01T00:00:00Z', signed_at: '2026-10-02T00:00:00Z', signer_name: 'Lama' },
    ]);
    expect(orphans[0].consents).toHaveLength(1);
    expect(orphans[0].consent).toBeUndefined();
    expect(consentStatus(orphans[0].consent, NOW)).toBe('none');
    expect(signedConsent(orphans[0])).toBeUndefined();
    attachConsents(orphans, []);
    const same = [{ dbId: 'o2', sponsorId: 's1' }];
    attachConsents(same, [
      { id: 'a', orphan_id: 'o2', sponsor_id: 's1', status: 'signed', expires_at: 'x', created_at: '2026-10-01T00:00:00Z', signed_at: '2026-10-02T00:00:00Z', signer_name: 'Ali' },
      { id: 'b', orphan_id: 'o2', sponsor_id: 's1', status: 'sent', expires_at: 'x', created_at: '2026-11-01T00:00:00Z' },
    ]);
    expect(activeConsent(same[0]).requestId).toBe('b');
    expect(signedConsent(same[0]).requestId).toBe('a');
  });

  it('melampirkan permintaan terkini bagi setiap anak, walaupun susunan baris bercampur', () => {
    const orphans = [{ dbId: 'o1' }, { dbId: 'o2' }];
    attachConsents(orphans, [
      { id: 'r2', orphan_id: 'o1', status: 'sent', expires_at: 'x', created_at: '2026-11-20T00:00:00Z' },
      { id: 'r1', orphan_id: 'o1', status: 'revoked', expires_at: 'x', created_at: '2026-11-10T00:00:00Z' },
      { id: 'r3', orphan_id: 'tiada', status: 'sent', expires_at: 'x', created_at: '2026-11-21T00:00:00Z' },
    ]);
    expect(orphans[0].consent.requestId).toBe('r2');
    expect(orphans[1].consent).toBeUndefined();
    expect(mapConsent({ id: 'r', status: 'signed', expires_at: 'e', created_at: 'c', signed_at: 's', signer_name: 'Ali' })).toMatchObject({ signedAt: 's', signerName: 'Ali' });
  });
});

describe('dokumen dan mesej', () => {
  const orphan = { id: 'AY-1', name: 'Danish', scCode: 'SC-1', yearOfBirth: 2016, monthlyAmount: 300, startDate: '2026-10-01', endDate: '2027-09-30', image: 'https://private/photo.jpg', photoId: 'x', notes: 'sulit' };
  const sponsor = { id: 's1', name: 'Ahmad', email: 'a@example.com', phone: '0123456789', monthly: 300, address: 'Rumah' };

  it('snapshot hanya mengandungi medan yang perlu (tiada gambar atau catatan dalaman)', () => {
    const snap = consentSnapshot(orphan, sponsor);
    expect(snap.orphan).toMatchObject({ id: 'AY-1', name: 'Danish', scCode: 'SC-1', monthlyAmount: 300 });
    expect(snap.orphan.image).toBeUndefined();
    expect(snap.orphan.notes).toBeUndefined();
    expect(snap.sponsor.address).toBeUndefined();
    expect(snap.sponsor.email).toBe('a@example.com');
  });

  it('pautan dan mesej mengandungi pautan, nama dan tarikh tamat', () => {
    const link = consentLink(TOKEN, 'https://sistem.example/');
    expect(link).toBe(`https://sistem.example/tandatangan/${TOKEN}`);
    const msg = consentMessage({ sponsor, orphan, link, expiresAt: '2026-12-09T03:00:00Z' });
    expect(msg).toContain('Assalamualaikum Ahmad');
    expect(msg).toContain('Danish');
    expect(msg).toContain(link);
    expect(msg).toMatch(/sah sehingga 9 Disember 2026/);
  });

  it('syarat tajaan sama dengan PDF dan menyebut jumlah serta hubungan rasmi', () => {
    const terms = sponsorTerms(amountLabel(300)).flat().map(s => (typeof s === 'string' ? s : s.t)).join('');
    expect(terms).toContain('RM300');
    expect(terms).toContain('orphan@syriacare.org.my');
    expect(sponsorTerms('RM300')).toHaveLength(5);
    expect(amountLabel(0)).toBe('RM____');
  });

  it('pengesahan: persetujuan, nama dan tandatangan diperlukan', () => {
    expect(validateSignature({ agreed: false, signature: 'x', name: 'Ali' })).toMatch(/kotak/);
    expect(validateSignature({ agreed: true, signature: 'x', name: ' ' })).toMatch(/nama/);
    expect(validateSignature({ agreed: true, signature: '', name: 'Ali' })).toMatch(/tandatangan/);
    expect(validateSignature({ agreed: true, signature: 'data:image/png;base64,abc', name: 'Ali' })).toBe('');
  });
});

describe('laluan halaman tandatangan', () => {
  it('hanya laluan /tandatangan/<64 hex> dikenali; token rosak menjadi kosong', () => {
    expect(signTokenFrom(`/tandatangan/${TOKEN}`)).toBe(TOKEN);
    expect(signTokenFrom(`/tandatangan/${TOKEN}/`)).toBe(TOKEN);
    expect(signTokenFrom('/tandatangan/abc')).toBe('');
    expect(signTokenFrom(`/tandatangan/${TOKEN.toUpperCase()}`)).toBe('');
    expect(signTokenFrom('/anak-yatim')).toBeNull();
    expect(signTokenFrom('/')).toBeNull();
    expect(signTokenFrom(`/tandatangan/${TOKEN}/lebih`)).toBeNull();
  });
});
