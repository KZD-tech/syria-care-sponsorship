import { describe, expect, it } from 'vitest';
import { canOpen, isPortalEntry, pathFor, routeFrom } from './router';

describe('router', () => {
  it('menukar halaman kepada URL dan sebaliknya', () => {
    expect(pathFor('dashboard')).toBe('/');
    expect(pathFor('orphanProfile', 'D24/06 70')).toBe('/anak-yatim/D24%2F06%2070');
    expect(routeFrom('/anak-yatim/D24%2F06%2070')).toEqual({ page: 'orphanProfile', id: 'D24/06 70' });
    expect(routeFrom('/penaja/abc-123/')).toEqual({ page: 'sponsorProfile', id: 'abc-123' });
    expect(routeFrom('/analisis')).toEqual({ page: 'analytics', id: null });
    expect(routeFrom('/')).toEqual({ page: 'dashboard', id: null });
    for (const page of ['orphans', 'sponsors', 'analytics', 'ngos', 'payments', 'annualReport', 'reminders', 'consents', 'staff', 'updates', 'myProfile']) {
      expect(routeFrom(pathFor(page)).page).toBe(page);
    }
  });

  it('URL tidak dikenali tidak dipetakan', () => {
    expect(routeFrom('/tiada')).toEqual({ page: null, id: null });
    expect(routeFrom('/analisis/x')).toEqual({ page: null, id: null });
  });

  it('menghadkan halaman ikut peranan', () => {
    expect(canOpen('analytics', { role: 'admin' })).toBe(true);
    expect(canOpen('analytics', { role: 'sponsor' })).toBe(false);
    expect(canOpen('myProfile', { role: 'sponsor' })).toBe(true);
    expect(canOpen('myProfile', { role: 'admin' })).toBe(false);
    expect(canOpen('staff', { role: 'admin', canManageStaff: false })).toBe(false);
    expect(canOpen('staff', { role: 'admin', canManageStaff: true })).toBe(true);
    expect(canOpen(null, { role: 'admin' })).toBe(false);
  });
});

describe('sponsor transaction history page', () => {
  it('maps to its own path and is open to sponsors only', () => {
    expect(routeFrom('/sejarah-transaksi')).toEqual({ page: 'myPayments', id: null });
    expect(canOpen('myPayments', { role: 'sponsor' })).toBe(true);
    expect(canOpen('myPayments', { role: 'admin' })).toBe(false);
  });
});

describe('activity log page', () => {
  it('maps to its own path and needs super admin rights', () => {
    expect(routeFrom('/log-aktiviti')).toEqual({ page: 'activityLog', id: null });
    expect(canOpen('activityLog', { role: 'admin', canManageStaff: true })).toBe(true);
    expect(canOpen('activityLog', { role: 'admin', canManageStaff: false })).toBe(false);
    expect(canOpen('activityLog', { role: 'sponsor' })).toBe(false);
  });
});

describe('sponsor portal entrance', () => {
  it('recognises /portal and a penaja.* host, and nothing else', () => {
    expect(isPortalEntry('/portal')).toBe(true);
    expect(isPortalEntry('/portal/')).toBe(true);
    expect(isPortalEntry('/', 'penaja.syriacare.org')).toBe(true);
    expect(isPortalEntry('/', 'sistem.syriacare.org')).toBe(false);
    expect(isPortalEntry('/portal-lain')).toBe(false);
    expect(isPortalEntry('/penaja')).toBe(false);
  });
});
