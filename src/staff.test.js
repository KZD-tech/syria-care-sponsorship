import { describe, expect, it } from 'vitest';
import { canManageStaff, validateStaff } from './staff';

const staff = { id: 1, name: 'Aina', email: 'aina@syriacare.org', role: 'admin' };

describe('pengurusan staf Syria Care', () => {
  it('menolak emel tidak sah dan emel berulang', () => {
    expect(validateStaff({ ...staff, email: 'salah' })).toMatch(/sah/);
    expect(validateStaff({ ...staff, id: 2 }, [staff])).toMatch(/digunakan/);
    expect(validateStaff(staff, [staff])).toBe('');
  });
  it('hanya admin utama boleh mengurus staf', () => {
    expect(canManageStaff(staff)).toBe(false);
    expect(canManageStaff({ role: 'super_admin' })).toBe(true);
  });
});
