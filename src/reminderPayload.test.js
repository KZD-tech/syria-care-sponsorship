import { describe, expect, it } from 'vitest';
import { REMINDER_TEMPLATES, reminderMessages } from './reminderPayload';
import { buildReminderGroups } from './reminders';

const T = '2026-11-15';
const sponsors = [{ id: 1, name: 'Ahmad Faizal', monthly: 300 }];
const kid = (id, name, extra = {}) => ({ id, name, sponsorId: 1, startDate: '2026-06-10', endDate: '2027-06-09', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL', ...extra });
const groupOf = orphans => buildReminderGroups({ orphans, sponsors, payments: [], month: '2026-11', today: T })[0];

describe('reminder templates for the WhatsApp API', () => {
  it('builds a payment reminder with the variables in the approved order', () => {
    const [m] = reminderMessages(groupOf([kid('AY-1', 'Danish'), kid('AY-2', 'Huda')]), T);
    expect(m.template).toBe('payment_reminder');
    expect(m.params).toEqual(['Ahmad Faizal', 'November 2026', 'Danish, Huda', 'RM 600']);
    expect(m.params).toHaveLength(REMINDER_TEMPLATES.payment_reminder.params.length);
  });
  it('sends a renewal template per kind, with AutoInfaq on its own', () => {
    const ending = { endDate: '2027-01-10', lastPaymentDate: '2026-11-02' };
    const messages = reminderMessages(groupOf([kid('AY-1', 'Danish', ending), kid('AY-2', 'Huda', { ...ending, typeOfPayment: 'AUTOINFAQ', endDate: '2027-01-05' })]), T);
    expect(messages.map(m => m.template)).toEqual(['contract_renewal', 'autodebit_renewal']);
    expect(messages[0].params).toEqual(['Ahmad Faizal', 'Danish', '31 Januari 2027']);
    expect(messages[1].params).toEqual(['Ahmad Faizal', 'Huda', '31 Januari 2027']);
  });
  it('never puts line breaks in a variable and caps its length', () => {
    const long = 'A'.repeat(300);
    const m = reminderMessages(groupOf([kid('AY-1', `Nama\nBaris ${long}`)]), T)[0];
    m.params.forEach(p => { expect(p).not.toMatch(/[\r\n]/); expect(p.length).toBeLessThanOrEqual(200); });
  });
  it('sends nothing for a sponsor with nothing to chase', () => {
    expect(reminderMessages({ sponsor: sponsors[0], items: [{ orphan: kid('AY-1', 'Danish'), payment: 'paid', expiry: false }] }, T)).toEqual([]);
  });
  it('every template has as many variables as its body uses', () => {
    Object.values(REMINDER_TEMPLATES).forEach(t => expect([...t.body.matchAll(/\{\{(\d+)\}\}/g)].map(x => Number(x[1])).sort((a, b) => b - a)[0]).toBe(t.params.length));
  });
});
