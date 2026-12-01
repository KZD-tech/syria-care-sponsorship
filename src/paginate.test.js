import { describe, expect, it } from 'vitest';
import { paginate } from './masterlistStats';

const rows = Array.from({ length: 130 }, (_, i) => i);

describe('paginate', () => {
  it('pages by the chosen size', () => {
    const v = paginate(rows, 2, 50);
    expect(v).toMatchObject({ page: 2, pages: 3, from: 51, to: 100 });
    expect(v.rows).toHaveLength(50);
  });
  it('shows everything on one page with "Semua"', () => {
    const v = paginate(rows, 3, 'all');
    expect(v).toMatchObject({ page: 1, pages: 1, from: 1, to: 130 });
    expect(v.rows).toHaveLength(130);
    expect(paginate([], 1, 'all')).toMatchObject({ pages: 1, from: 0, to: 0 });
  });
});
