import { describe, expect, it } from 'vitest';
import { getOrphanHistory, getSponsorHistory, recordAssignment } from './history';

const sponsors = [{ id: 1, name: 'Ahmad' }, { id: 2, name: 'Amanah' }];
const previous = { id: 'AY-001', name: 'Danish', sponsorId: 1, startDate: '2026-01-01', endDate: '2026-07-01', durationMonths: 6 };

describe('sejarah penajaan', () => {
  it('merekodkan pertukaran dan penamatan penaja tanpa mengubah rekod lama', () => {
    const changed = recordAssignment({ previous, updated: { ...previous, sponsorId: 2 }, sponsors });
    expect(changed[0].sponsorName).toBe('Amanah');
    expect(changed[0].orphanName).toBe('Danish');
    const removed = recordAssignment({ previous, updated: { ...previous, sponsorId: null }, sponsors });
    expect(removed[0].action).toBe('removed');
    expect(removed[0].sponsorName).toBe('Belum ditaja');
  });
  it('tidak membuat rekod jika tiada perubahan dan menyusun sejarah penaja', () => {
    expect(recordAssignment({ previous, updated: previous, sponsors })).toEqual([]);
    const history = getOrphanHistory(previous, sponsors);
    expect(history[0].sponsorName).toBe('Ahmad');
    expect(getSponsorHistory([previous], 1).length).toBe(1);
  });
});
