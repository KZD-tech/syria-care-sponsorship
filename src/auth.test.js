import { describe, expect, it } from 'vitest';
import { getSession, login } from './auth';

describe('auth tanpa konfigurasi Supabase', () => {
  it('menolak login dan tidak mencipta sesi apabila Supabase belum ditetapkan', async () => {
    const result = await login('demo@example.test', 'not-a-real-password');
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Supabase/);
    expect(await getSession()).toBeNull();
  });
});
