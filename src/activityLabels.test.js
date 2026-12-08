import { describe, expect, it } from 'vitest';
import { CATEGORIES, actionLabel, categoryOf } from './activityLog';

describe('activity log labels', () => {
  it.each(['auth.otp_verified', 'auth.password_reset_requested', 'staff.removed', 'debit.mandate', 'debit.failed', 'note.create', 'followup.done', 'followup.reopen', 'message_template.saved', 'message_template.reset'])('%s has a Malay label and a filter category', action => {
    expect(actionLabel(action)).not.toBe(action);
    expect(CATEGORIES.some(c => c.id === categoryOf(action))).toBe(true);
  });
});
