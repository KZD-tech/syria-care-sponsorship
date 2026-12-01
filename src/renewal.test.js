import { describe, expect, it } from 'vitest';
import { latestRenewal, mapRenewal, PREVIEW_TOKEN, proposeRenewal, renewalLink, renewalSnapshot, renewalState, unhandledAnswers } from './renewal';
import { renewalTokenFrom } from './router';

const T = '2026-12-20';
const row = (extra = {}) => ({ id: 'r1', sponsor_id: 's1', status: 'sent', snapshot: { children: [{ id: 'o1', code: 'AY-1', name: 'Danish', end_date: '2027-01-10', auto_debit: true }] }, expires_at: '2027-01-10T00:00:00Z', created_at: '2026-12-01T00:00:00Z', ...extra });

describe('renewal helpers', () => {
  it('builds the link and recognises the token in the path', () => {
    const token = 'a'.repeat(64);
    expect(renewalLink(token, 'https://x.example/')).toBe(`https://x.example/sambung/${token}`);
    expect(renewalTokenFrom(`/sambung/${token}`)).toBe(token);
    expect(renewalTokenFrom('/sambung/pendek')).toBe('');
    expect(renewalTokenFrom('/tandatangan/' + token)).toBeNull();
    expect(PREVIEW_TOKEN).toHaveLength(64);
  });
  it('snapshots only the children whose contract is ending or ended', () => {
    const group = { sponsor: { name: 'Ahmad' }, items: [
      { orphan: { id: 'AY-1', dbId: 'o1', name: 'Danish', endDate: '2027-01-10' }, expiry: true, autoDebit: true, ended: false },
      { orphan: { id: 'AY-2', name: 'Huda', endDate: '2027-06-10' }, expiry: false },
    ] };
    expect(renewalSnapshot(group)).toEqual({ sponsor: { name: 'Ahmad' }, children: [{ id: 'o1', code: 'AY-1', name: 'Danish', end_date: '2027-01-10', auto_debit: true, ended: false }] });
  });
  it('tells the state, finds the latest answer and what is still to be handled', () => {
    expect(renewalState(mapRenewal(row()), new Date('2026-12-20').getTime())).toBe('sent');
    expect(renewalState(mapRenewal(row({ expires_at: '2026-12-10T00:00:00Z' })), new Date('2026-12-20').getTime())).toBe('expired');
    const a = mapRenewal(row({ id: 'a', status: 'revoked', created_at: '2026-12-02T00:00:00Z' }));
    const b = mapRenewal(row({ id: 'b', status: 'agreed', responded_at: '2026-12-10T00:00:00Z', created_at: '2026-12-03T00:00:00Z' }));
    const c = mapRenewal(row({ id: 'c', sponsor_id: 's2', status: 'declined', responded_at: '2026-12-05T00:00:00Z', handled_at: '2026-12-06T00:00:00Z' }));
    expect(latestRenewal([a, b, c], 's1').id).toBe('b'); // withdrawn links never count
    expect(unhandledAnswers([a, b, c]).map(r => r.id)).toEqual(['b']);
  });
  it('proposes the next contract: the day after the old end, or today if it has passed, same length as before', () => {
    const orphans = [{ id: 'AY-1', endDate: '2027-01-10', durationMonths: 6 }, { id: 'AY-2', endDate: '2026-11-15', durationMonths: 12 }];
    const request = mapRenewal(row({ snapshot: { children: [{ code: 'AY-1', end_date: '2027-01-10', auto_debit: true }, { code: 'AY-2', end_date: '2026-11-15' }, { code: 'AY-9', end_date: '2027-01-01' }] } }));
    const [a, b, ...rest] = proposeRenewal(request, orphans, T);
    expect(rest).toEqual([]); // AY-9 is not one of our children any more
    expect(a).toMatchObject({ code: 'AY-1', startDate: '2027-01-11', durationMonths: 6, endDate: '2027-07-11', autoDebit: true });
    expect(b).toMatchObject({ code: 'AY-2', startDate: T, durationMonths: 12, endDate: '2027-12-20' });
  });
});
