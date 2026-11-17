import { describe, expect, it } from 'vitest';
import { buildCsv, escapeCsv } from './export';

describe('keselamatan eksport CSV', () => {
  it('meneutralkan formula hamparan (CSV injection)', () => {
    expect(escapeCsv('=HYPERLINK("http://x","klik")')).toBe('"\'=HYPERLINK(""http://x"",""klik"")"');
    expect(escapeCsv('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(escapeCsv('+cmd|calc')).toBe("'+cmd|calc");
    expect(escapeCsv('-2+3+cmd')).toBe("'-2+3+cmd");
  });

  it('tidak mengubah nombor telefon, nombor negatif atau teks biasa', () => {
    expect(escapeCsv('+60 12-345 6789')).toBe('+60 12-345 6789');
    expect(escapeCsv('-300')).toBe('-300');
    expect(escapeCsv('ALI, BIN ABU')).toBe('"ALI, BIN ABU"');
    expect(escapeCsv(null)).toBe('');
  });

  it('menggunakan peneutralan dalam setiap sel', () => {
    expect(buildCsv([{ a: '=1+1' }], ['a'])).toBe("a\r\n'=1+1");
  });
});
