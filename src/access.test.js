import { describe, expect, it } from 'vitest';
import { sponsorAccessUrl } from './access';
describe('pautan akses penaja', () => {
  it('membina pautan khusus mengikut ID penaja', () => {
    expect(sponsorAccessUrl(2, 'https://tajaan.syriacare.org')).toBe('https://tajaan.syriacare.org/?sponsor=2');
  });
});
