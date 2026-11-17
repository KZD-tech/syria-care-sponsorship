import { describe, expect, it } from 'vitest';
import { validateNgo } from './ngo';
import { mapNgo, mapOrphan } from './db';
import { friendlyError, ngoToRow, orphanToRow } from './dbWrite';

// Synthetic data only.
const existing = [{ id: 'n1', code: 'NGO01', name: 'ULFAH' }, { id: 'n2', code: 'NGO02', name: 'EMAAR' }];

describe('NGO', () => {
  it('mengesahkan kod dan nama unik', () => {
    expect(validateNgo({ code: 'ngo03', name: 'KM' }, existing)).toBe('');
    expect(validateNgo({ code: 'bad code', name: 'KM' }, existing)).toMatch(/Kod NGO/);
    expect(validateNgo({ code: 'NGO01', name: 'KM' }, existing)).toMatch(/sudah digunakan/);
    expect(validateNgo({ id: 'n1', code: 'NGO01', name: 'ULFAH' }, existing)).toBe('');
    expect(validateNgo({ code: 'NGO09', name: 'emaar' }, existing)).toMatch(/Nama EMAAR/);
    expect(validateNgo({ code: 'NGO09', name: 'X', email: 'tak-sah' }, existing)).toMatch(/Emel/);
  });

  it('memetakan NGO ke dan dari jadual', () => {
    expect(ngoToRow({ code: ' ngo01 ', name: 'ulfah', email: 'A@B.CO', active: false })).toMatchObject({ code: 'NGO01', name: 'ULFAH', email: 'a@b.co', active: false, country: null });
    expect(mapNgo({ id: 'n1', code: 'NGO01', name: 'ULFAH', full_name: null, active: true })).toMatchObject({ code: 'NGO01', fullName: '', active: true });
  });

  it('anak yatim merujuk NGO melalui id dan memaparkan nama serta kod semasa', () => {
    const ngosById = new Map([['n1', { id: 'n1', code: 'NGO01', name: 'ULFAH FOUNDATION' }]]);
    const orphan = mapOrphan({ id: 'o1', external_id: 'T1', name: 'A', ngo: 'ULFAH', ngo_id: 'n1', status: 'active' }, new Map(), [], ngosById);
    expect(orphan).toMatchObject({ ngo: 'ULFAH FOUNDATION', ngoId: 'n1', ngoCode: 'NGO01' });
    expect(orphanToRow({ ...orphan, id: 'T1' })).toMatchObject({ ngo_id: 'n1', ngo: 'ULFAH FOUNDATION' });
    expect(orphanToRow({ id: 'T2', name: 'B', ngo: 'km' })).toMatchObject({ ngo_id: null, ngo: 'KM' });
  });

  it('mesej ralat NGO', () => {
    expect(friendlyError({ code: '23503', message: 'violates foreign key constraint' }).message).toMatch(/tidak boleh dipadam/);
    expect(friendlyError({ code: '23505', message: 'ngos_code_key' }).message).toMatch(/Kod NGO/);
  });
});
