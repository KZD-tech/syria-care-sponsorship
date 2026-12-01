import { describe, expect, it } from 'vitest';
import { reminderEmailData } from './emailApi';

describe('reminderEmailData', () => {
  const group = {
    month: '2026-12',
    items: [
      { orphan: { id: 'AY-1', name: 'Danish', endDate: '2027-06-09' }, payment: 'overdue', amount: 300, expiry: false },
      { orphan: { id: 'AY-2', name: 'Huda', endDate: '2027-01-10' }, payment: 'paid', amount: 300, expiry: true, autoDebit: true },
      { orphan: { id: 'AY-3', name: 'Zain', endDate: '2026-11-15' }, payment: 'none', amount: 300, expiry: true, autoDebit: true, ended: true },
    ],
  };
  it('splits unpaid children from contracts and keeps the AutoInfaq flags', () => {
    expect(reminderEmailData(group)).toEqual({
      month: '2026-12',
      payments: [{ name: 'Danish', code: 'AY-1', amount: 300, state: 'overdue' }],
      contracts: [
        { name: 'Huda', code: 'AY-2', endDate: '2027-01-10', autoDebit: true, ended: false },
        { name: 'Zain', code: 'AY-3', endDate: '2026-11-15', autoDebit: true, ended: true },
      ],
    });
  });
});
