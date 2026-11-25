import { describe, expect, it } from 'vitest';
import { portalState } from './portalApi';
import { validateNewPassword } from './auth';
import { isPasswordSetupPath } from './router';

describe('portal state', () => {
  it('reads the account state', () => {
    expect(portalState({})).toBe('none');
    expect(portalState({ linked: true })).toBe('invited');
    expect(portalState({ linked: true, lastSignInAt: '2026-11-01T00:00:00Z' })).toBe('active');
    expect(portalState({ linked: true, lastSignInAt: 'x', banned: true })).toBe('disabled');
  });
});

describe('password setup', () => {
  it('validates the new password', () => {
    expect(validateNewPassword('short1', 'short1')).toMatch(/sekurang-kurangnya/);
    expect(validateNewPassword('abcdefghijkl', 'abcdefghijkl')).toMatch(/huruf dan nombor/);
    expect(validateNewPassword('abcdefghij12', 'abcdefghij13')).toMatch(/tidak sama/);
    expect(validateNewPassword('abcdefghij12', 'abcdefghij12')).toBe('');
  });
  it('recognises its page path', () => {
    expect(isPasswordSetupPath('/tetapkan-kata-laluan')).toBe(true);
    expect(isPasswordSetupPath('/tetapkan-kata-laluan/')).toBe(true);
    expect(isPasswordSetupPath('/penaja')).toBe(false);
  });
});
