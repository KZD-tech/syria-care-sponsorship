import { describe, expect, it } from 'vitest';
import { getCurrentUser, login } from './auth';

describe('keselamatan auth prototaip', () => {
  it('tidak menyimpan kata laluan lalai atau mencipta sesi daripada login tempatan', () => {
    expect(login('demo@example.test', 'not-a-real-password')).toEqual({
      success: false,
      error: 'Login prototaip dimatikan. Gunakan Supabase Auth.',
    });
    expect(getCurrentUser()).toBeNull();
  });
});
