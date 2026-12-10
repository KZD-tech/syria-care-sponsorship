import { describe, expect, it } from 'vitest';
import { malayMessage } from './malayError';

describe('malayMessage', () => {
  it('menterjemah ralat Inggeris yang biasa', () => {
    expect(malayMessage(new Error('Failed to fetch'))).toMatch(/sambungan internet/);
    expect(malayMessage({ message: 'JWT expired' })).toMatch(/log masuk semula/);
    expect(malayMessage('new row violates row-level security policy for table "x"')).toMatch(/tiada kebenaran/);
    expect(malayMessage('duplicate key value violates unique constraint')).toMatch(/sudah wujud/);
  });
  it('membiarkan mesej Melayu dan memberi ganti bila kosong', () => {
    expect(malayMessage(new Error('Emel ini sudah digunakan.'))).toBe('Emel ini sudah digunakan.');
    expect(malayMessage(null)).toBe('Ralat tidak diketahui.');
  });
});
