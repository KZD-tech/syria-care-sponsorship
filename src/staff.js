export const STAFF_ROLES = [
  { id: 'super_admin', label: 'Admin Utama', description: 'Akses penuh, termasuk pengurusan staf.' },
  { id: 'admin', label: 'Admin', description: 'Urus anak, penaja, bayaran dan surat persetujuan.' },
  { id: 'viewer', label: 'Pemerhati', description: 'Lihat data sahaja, tanpa membuat perubahan.' },
];

export function validateStaff(staff, existing = []) {
  if (!staff.name?.trim()) return 'Nama staf diperlukan.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(staff.email)) return 'Masukkan emel yang sah.';
  if (existing.some(s => s.email.toLowerCase() === staff.email.toLowerCase() && s.id !== staff.id)) return 'Emel ini telah digunakan oleh staf lain.';
  if (!STAFF_ROLES.some(r => r.id === staff.role)) return 'Sila pilih peranan staf.';
  return '';
}

export function canManageStaff(user) {
  return user?.role === 'super_admin';
}
