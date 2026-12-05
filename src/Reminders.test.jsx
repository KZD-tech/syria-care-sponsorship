import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import Reminders from './Reminders.jsx';

afterEach(cleanup);
const T = '2026-11-15';
const sponsors = [
  { id: 1, name: 'Ahmad', phone: '012-3456789', email: 'a@example.com', monthly: 300 },
  { id: 2, name: 'Siti', phone: '011-2233445', email: '', monthly: 300 },
  { id: 3, name: 'Tanpa Telefon', phone: '', email: 'x@example.com', monthly: 300 },
];
const kid = (id, name, sponsorId, extra = {}) => ({ id, name, sponsorId, startDate: '2026-06-10', endDate: '2027-06-09', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL', ...extra });
const orphans = [
  kid('AY-1', 'Danish', 1, { lastPaymentDate: '2026-11-02' }),            // paid this month
  kid('AY-2', 'Huda', 2),                                                  // unpaid this month
  kid('AY-3', 'Yusuf', 3),                                                 // unpaid, sponsor has no phone
  kid('AY-4', 'Zain', 2, { endDate: '2027-01-10', typeOfPayment: 'AUTOINFAQ', lastPaymentDate: '2026-11-03' }), // contract ending, AutoInfaq
];
const setup = (props = {}) => { const onSent = vi.fn(); render(<Reminders orphans={orphans} sponsors={sponsors} payments={[]} onSent={onSent} onPay={() => {}} today={T} {...props} />); return { onSent }; };

describe('Peringatan', () => {
  it('shows who has not paid by default, with the AutoInfaq contract flagged', () => {
    setup();
    expect(screen.getByText('Huda')).toBeTruthy();
    expect(screen.getByText('Yusuf')).toBeTruthy();
    expect(screen.queryByText('Danish')).toBeNull(); // paid, hidden from "Belum bayar"
    expect(screen.getByText('AutoInfaq')).toBeTruthy();
  });

  it('can show those who have paid, and only contracts about to end', () => {
    setup();
    fireEvent.click(within(screen.getByLabelText('Status bayaran')).getByRole('button', { name: 'Sudah bayar' }));
    expect(screen.getByText('Danish')).toBeTruthy();
    expect(screen.queryByText('Huda')).toBeNull();
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    expect(screen.getByText('Zain')).toBeTruthy();
    expect(screen.queryByText('Danish')).toBeNull();
  });

  it('reminds everyone one by one, skipping sponsors without a phone', () => {
    const { onSent } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Ingatkan semua \(1\)/ })); // Ahmad has paid and Tanpa Telefon has no number, so only Siti is in the queue
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Penaja 1 daripada 1/)).toBeTruthy();
    const link = within(dialog).getByRole('link', { name: /Buka WhatsApp/ });
    expect(link.getAttribute('href')).toContain('wa.me/');
    fireEvent.click(link);
    expect(onSent).toHaveBeenCalledWith(expect.objectContaining({ sponsor: expect.objectContaining({ name: 'Siti' }) }), 'whatsapp');
    expect(within(dialog).getByText(/dibuka di WhatsApp/)).toBeTruthy();
  });
});

describe('Peringatan pukal', () => {
  const pick = name => fireEvent.click(screen.getByLabelText(`Pilih ${name}`));

  it('selects sponsors, marks them as reminded in one go with the chosen channel', async () => {
    const onMarkMany = vi.fn().mockResolvedValue();
    setup({ onMarkMany });
    expect(screen.queryByText(/penaja dipilih/)).toBeNull();
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    expect(screen.getByRole('status').textContent).toMatch(/2 penaja dipilih/); // Siti and Tanpa Telefon; Ahmad has paid
    fireEvent.click(screen.getByRole('button', { name: /Tandakan sudah diingatkan/ }));
    const dialog = screen.getByRole('dialog', { name: 'Tandakan sudah diingatkan' });
    fireEvent.change(within(dialog).getByLabelText('Saluran peringatan'), { target: { value: 'phone' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Tandakan 2 penaja/ }));
    await vi.waitFor(() => expect(onMarkMany).toHaveBeenCalledTimes(1));
    expect(onMarkMany.mock.calls[0][0].map(g => g.sponsor.name).sort()).toEqual(['Siti', 'Tanpa Telefon']);
    expect(onMarkMany.mock.calls[0][1]).toBe('phone');
  });

  it('keeps the API button off until the API is connected', () => {
    setup();
    pick('Siti');
    expect(screen.getByRole('button', { name: /Hantar melalui API WhatsApp/ }).disabled).toBe(true);
  });

  it('sends the chosen sponsors through the API and lists the ones that failed', async () => {
    const onSendApi = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 2, ok: true }, { sponsorId: 3, ok: false, error: 'Tiada nombor telefon yang sah.' }] });
    setup({ onSendApi, apiEnabled: true });
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    fireEvent.click(screen.getByRole('button', { name: /Hantar melalui API WhatsApp/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Hasil penghantaran API' });
    expect(dialog.textContent).toMatch(/1 mesej dihantar dan direkodkan/);
    expect(within(dialog).getByText(/Tanpa Telefon: Tiada nombor telefon yang sah/)).toBeTruthy();
    expect(onSendApi.mock.calls[0][0]).toHaveLength(2);
  });

  it('explains when the API is not connected on the server', async () => {
    setup({ onSendApi: vi.fn().mockResolvedValue({ configured: false, results: [] }), apiEnabled: true });
    pick('Siti');
    fireEvent.click(screen.getByRole('button', { name: /Hantar melalui API WhatsApp/ }));
    expect((await screen.findByRole('dialog', { name: 'Hasil penghantaran API' })).textContent).toMatch(/belum disambungkan/);
  });

  it('reminds only the chosen sponsors one by one', () => {
    setup();
    pick('Siti');
    fireEvent.click(screen.getByRole('button', { name: /Ingatkan satu demi satu/ }));
    expect(within(screen.getByRole('dialog', { name: 'Ingatkan semua penaja' })).getByText(/Penaja 1 daripada 1/)).toBeTruthy();
  });
});

describe('Peringatan: bilangan penaja sehalaman', () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ id: 100 + i, name: `Penaja ${String(i).padStart(2, '0')}`, phone: '012-3456789', email: '', monthly: 300 }));
  const kids = many.map((s, i) => ({ ...kid(`AY-${i}`, `Anak ${i}`), sponsorId: s.id }));

  it('shows 15 at first and lets the admin expand to 50, 100 or 500', () => {
    sessionStorage.clear();
    render(<Reminders orphans={kids} sponsors={many} payments={[]} onPay={() => {}} onSent={() => {}} today={T} />);
    expect(screen.getAllByRole('checkbox', { name: /^Pilih Penaja/ })).toHaveLength(15);
    fireEvent.change(screen.getByLabelText('Bilangan penaja sehalaman'), { target: { value: '50' } });
    expect(screen.getAllByRole('checkbox', { name: /^Pilih Penaja/ })).toHaveLength(40);
    expect([...screen.getByLabelText('Bilangan penaja sehalaman').options].map(o => o.value)).toEqual(['15', '50', '100', '500']);
  });
});

describe('Peringatan: buka profil penaja', () => {
  it('opens the sponsor profile from the name', () => {
    const onOpenSponsor = vi.fn();
    render(<Reminders orphans={orphans} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onOpenSponsor={onOpenSponsor} today={T} />);
    fireEvent.click(screen.getByRole('button', { name: 'Siti' }));
    expect(onOpenSponsor).toHaveBeenCalledWith(sponsors[1]);
  });
});

describe('Peringatan: sambung tajaan sahaja', () => {
  it('leaves the payment part out of the renewal reminder, and the renewal part out of a payment reminder', async () => {
    // unpaid AND contract ending: both reasons apply to the same child
    const ending = [{ id: 'AY-9', name: 'Zain', sponsorId: 1, startDate: '2026-06-10', endDate: '2027-01-10', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL' }];
    const { reminderEmailData } = await import('./emailApi');
    const seen = [];
    const onSendEmail = vi.fn(async groups => { groups.forEach(g => seen.push(reminderEmailData(g, T))); return { configured: true, results: [] }; });
    render(<Reminders orphans={ending} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onSendEmail={onSendEmail} emailEnabled today={T} />);

    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel berjenama/ }));
    await screen.findByRole('dialog', { name: 'Hasil penghantaran API' });
    expect(seen[0].payments).toEqual([]);
    expect(seen[0].contracts.map(c => c.code)).toEqual(['AY-9']);

    cleanup();
    seen.length = 0;
    render(<Reminders orphans={ending} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onSendEmail={onSendEmail} emailEnabled today={T} />);
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Bayaran' }));
    fireEvent.click(screen.getByLabelText('Pilih semua penaja'));
    fireEvent.click(screen.getByRole('button', { name: /Hantar emel berjenama/ }));
    await screen.findByRole('dialog', { name: 'Hasil penghantaran API' });
    expect(seen[0].contracts).toEqual([]);
    expect(seen[0].payments.map(p => p.code)).toEqual(['AY-9']);
  });
});

describe('Peringatan: pautan jawapan sambung tajaan', () => {
  const link = 'https://syria-care-sponsorship.vercel.app/sambung/' + 'd'.repeat(64);
  const ending = [{ id: 'AY-9', name: 'Zain', sponsorId: 1, startDate: '2026-06-10', endDate: '2027-01-10', durationMonths: 12, monthlyAmount: 300, typeOfPayment: 'MANUAL', lastPaymentDate: '2026-11-02' }];

  it('puts a private answer link in the WhatsApp message for a contract that is ending', async () => {
    const onRenewalLink = vi.fn().mockResolvedValue(link);
    render(<Reminders orphans={ending} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onRenewalLink={onRenewalLink} today={T} />);
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }));
    const box = await screen.findByLabelText('Mesej peringatan');
    expect(box.value).toContain(link);
    expect(onRenewalLink).toHaveBeenCalledTimes(1);
  });

  it('falls back to asking for SETUJU or TIDAK when the link cannot be made', async () => {
    render(<Reminders orphans={ending} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onRenewalLink={vi.fn().mockRejectedValue(new Error('gagal'))} today={T} />);
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/ }));
    expect((await screen.findByLabelText('Mesej peringatan')).value).toContain('SETUJU atau TIDAK');
  });

  it('makes the link for each sponsor only when their turn comes in the one-by-one queue', async () => {
    const onRenewalLink = vi.fn().mockResolvedValue(link);
    render(<Reminders orphans={ending} sponsors={sponsors} payments={[]} onPay={() => {}} onSent={() => {}} onRenewalLink={onRenewalLink} today={T} />);
    fireEvent.click(within(screen.getByLabelText('Jenis peringatan')).getByRole('button', { name: 'Kontrak hampir tamat' }));
    fireEvent.click(screen.getByRole('button', { name: /Ingatkan semua/ }));
    const box = await screen.findByLabelText('Mesej peringatan');
    await vi.waitFor(() => expect(box.value).toContain(link));
    expect(onRenewalLink).toHaveBeenCalledTimes(1);
  });
});

import { ReminderComposer } from './Reminders.jsx';
describe('ReminderComposer: send through the system', () => {
  const group = { sponsor: sponsors[1], month: '2026-11', items: [{ orphan: orphans[1], payment: 'due', amount: 300 }] };

  it('offers the system send button only when API sending is on, and shows the result', async () => {
    const onSendApi = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 2, ok: true }] });
    render(<ReminderComposer group={group} channel="whatsapp" today={T} apiEnabled onSendApi={onSendApi} onClose={() => {}} onSent={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Hantar melalui sistem/ }));
    expect((await screen.findByRole('status')).textContent).toMatch(/dihantar/);
    expect(onSendApi).toHaveBeenCalledWith([group]);
    cleanup();
    render(<ReminderComposer group={group} channel="whatsapp" today={T} onClose={() => {}} onSent={() => {}} />);
    expect(screen.queryByRole('button', { name: /Hantar melalui sistem/ })).toBeNull();
  });

  it('shows the error when the system cannot send', async () => {
    const onSendApi = vi.fn().mockResolvedValue({ configured: true, results: [{ sponsorId: 2, ok: false, error: 'Sesi WhatsApp Murpati tidak bersambung.' }] });
    render(<ReminderComposer group={group} channel="whatsapp" today={T} apiEnabled onSendApi={onSendApi} onClose={() => {}} onSent={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /Hantar melalui sistem/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/tidak bersambung/);
  });
});
