import { describe, expect, it } from 'vitest';
import { followUpState, mapNote, notesBySponsor, openFollowUps, validateNote } from './sponsorNotes';

const T = '2026-12-01';
const note = (extra = {}) => mapNote({ id: 'n1', sponsor_id: 's1', kind: 'call', body: 'Telefon', follow_up_on: null, follow_up_done_at: null, created_at: '2026-11-30T03:00:00Z', ...extra });

describe('sponsor notes', () => {
  it('works out the state of a follow-up', () => {
    expect(followUpState(note(), T)).toBe('none');
    expect(followUpState(note({ follow_up_on: '2026-11-28' }), T)).toBe('overdue');
    expect(followUpState(note({ follow_up_on: '2026-12-01' }), T)).toBe('today');
    expect(followUpState(note({ follow_up_on: '2026-12-05' }), T)).toBe('upcoming');
    expect(followUpState(note({ follow_up_on: '2026-11-28', follow_up_done_at: '2026-11-29T01:00:00Z' }), T)).toBe('done');
  });
  it('lists only open follow-ups, oldest first, and can limit them to one person', () => {
    const notes = [note({ id: 'a', follow_up_on: '2026-12-05' }), note({ id: 'b', follow_up_on: '2026-11-28', assigned_to: 'u2' }), note({ id: 'c', follow_up_on: '2026-11-20', follow_up_done_at: '2026-11-21T00:00:00Z' }), note({ id: 'd' })];
    expect(openFollowUps(notes, T).map(n => n.id)).toEqual(['b', 'a']);
    expect(openFollowUps(notes, T, { mine: 'u1' }).map(n => n.id)).toEqual(['a']); // 'b' belongs to somebody else; unassigned ones are everyone's
    expect(openFollowUps(notes, T, { mine: 'u2' }).map(n => n.id)).toEqual(['b', 'a']);
  });
  it('groups by sponsor, newest first', () => {
    const map = notesBySponsor([note({ id: 'old', created_at: '2026-11-01T00:00:00Z' }), note({ id: 'new', created_at: '2026-11-30T00:00:00Z' }), note({ id: 'x', sponsor_id: 's2' })]);
    expect(map.get('s1').map(n => n.id)).toEqual(['new', 'old']);
    expect(map.get('s2')).toHaveLength(1);
  });
  it('validates a note before saving', () => {
    expect(validateNote({ body: '  ' }, T)).toMatch(/Tulis catatan/);
    expect(validateNote({ body: 'x'.repeat(2001) }, T)).toMatch(/terlalu panjang/);
    expect(validateNote({ body: 'ok', followUpOn: '2026-11-30' }, T)).toMatch(/sebelum hari ini/);
    expect(validateNote({ body: 'ok', followUpOn: 'esok' }, T)).toMatch(/tidak sah/);
    expect(validateNote({ body: 'ok', followUpOn: '2026-12-03' }, T)).toBe('');
    expect(validateNote({ body: 'ok' }, T)).toBe('');
  });
});
