import { describe, expect, it } from 'vitest';
import { searchEntities } from './globalSearch';

const sponsors = [
  { id: 's1', name: 'AHMAD FAIZAL HAMID', phone: '012-345 6710', email: 'faizal@example.com', address: 'Shah Alam' },
  { id: 's2', name: 'SITI NORHALIZA ABDULLAH', phone: '60196936212', email: '', address: '' },
  { id: 's3', name: 'HAMID TAN', phone: '', email: '', address: '' },
];
const orphans = [
  { id: 'AY-1001', name: 'MUHAMMAD AL-HALABI', scCode: 'SC-2601', sponsorId: 's1', location: 'IDLIB' },
  { id: 'AY-1002', name: 'AISYAH NASSER', scCode: 'SC-2602', sponsorId: 's2', location: 'HALAB' },
];

describe('global search', () => {
  it('needs at least two characters', () => {
    expect(searchEntities({ sponsors, orphans, query: 'a' })).toEqual({ sponsors: [], orphans: [] });
  });
  it('matches every word, in any order and any letter case', () => {
    expect(searchEntities({ sponsors, orphans, query: 'faizal ahmad' }).sponsors.map(s => s.id)).toEqual(['s1']);
    expect(searchEntities({ sponsors, orphans, query: 'SITI NOR' }).sponsors.map(s => s.id)).toEqual(['s2']);
  });
  it('ranks a name that starts with the word above one that merely contains it', () => {
    expect(searchEntities({ sponsors, orphans, query: 'hamid' }).sponsors.map(s => s.id)).toEqual(['s3', 's1']);
  });
  it('finds a sponsor by phone number however it is written', () => {
    expect(searchEntities({ sponsors, orphans, query: '0123456710' }).sponsors.map(s => s.id)).toEqual(['s1']);
    expect(searchEntities({ sponsors, orphans, query: '6019693' }).sponsors.map(s => s.id)).toEqual(['s2']);
  });
  it('finds a child by code, SC code or the sponsor’s name', () => {
    expect(searchEntities({ sponsors, orphans, query: 'ay-1002' }).orphans.map(o => o.id)).toEqual(['AY-1002']);
    expect(searchEntities({ sponsors, orphans, query: 'sc-2601' }).orphans.map(o => o.id)).toEqual(['AY-1001']);
    expect(searchEntities({ sponsors, orphans, query: 'siti' }).orphans.map(o => o.id)).toEqual(['AY-1002']);
  });
  it('limits the results', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, name: `AHMAD ${i}` }));
    expect(searchEntities({ sponsors: many, query: 'ahmad', limit: 6 }).sponsors).toHaveLength(6);
  });
});
