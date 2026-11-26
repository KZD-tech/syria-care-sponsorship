import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import LoginPage from './LoginPage.jsx';

afterEach(cleanup);

describe('LoginPage', () => {
  it('shows the staff wording by default', () => {
    render(<LoginPage />);
    expect(screen.getByText('Sistem Pengurusan Tajaan Anak Yatim')).toBeTruthy();
    expect(screen.getByText(/Hubungi admin Syria Care untuk jemputan/)).toBeTruthy();
  });
  it('shows the sponsor portal wording on the sponsor entrance', () => {
    render(<LoginPage variant="sponsor" />);
    expect(screen.getByText('Portal Penaja')).toBeTruthy();
    expect(screen.getByText(/sejarah transaksi anda/)).toBeTruthy();
    expect(screen.getByPlaceholderText('emel@anda.com')).toBeTruthy();
    expect(screen.queryByText('Sistem Pengurusan Tajaan Anak Yatim')).toBeNull();
  });
});
