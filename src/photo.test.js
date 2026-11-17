import { describe, expect, it } from 'vitest';
import { validatePhoto } from './photo';

describe('muat naik gambar profil', () => {
  it('menerima JPG, PNG dan WEBP sehingga 2MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validatePhoto({ type, size: 2 * 1024 * 1024 })).toBe('');
    }
  });
  it('menolak fail bukan gambar dan gambar melebihi 2MB', () => {
    expect(validatePhoto({ type: 'application/pdf', size: 1000 })).toMatch(/JPG, PNG/);
    expect(validatePhoto({ type: 'image/png', size: 2 * 1024 * 1024 + 1 })).toMatch(/2MB/);
  });
});
