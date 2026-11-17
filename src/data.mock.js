// Mock data for development
// In production, this will be replaced with Supabase data

export const TODAY = new Date().toISOString().split('T')[0];

export const initialOrphans = [
  {
    id: '1',
    name: 'Ahmad Zaki',
    age: 10,
    gender: 'Lelaki',
    location: 'Damascus, Syria',
    school: 'Al-Amal School',
    grade: 'Grade 4',
    photo: 'AZ',
    color: '#3b82f6',
    bio: 'Ahmad is a bright student who loves mathematics and science.',
    needs: ['Education', 'Healthcare', 'Nutrition'],
    status: 'active',
    sponsor_id: '1',
    sponsorship_start: '2024-01-01',
    sponsorship_end: '2025-12-31',
  },
  {
    id: '2',
    name: 'Fatima Noor',
    age: 8,
    gender: 'Perempuan',
    location: 'Aleppo, Syria',
    school: 'Hope Elementary',
    grade: 'Grade 2',
    photo: 'FN',
    color: '#ec4899',
    bio: 'Fatima enjoys drawing and wants to become a teacher.',
    needs: ['Education', 'Clothing'],
    status: 'active',
    sponsor_id: '2',
    sponsorship_start: '2024-03-01',
    sponsorship_end: '2025-02-28',
  },
];

export const initialSponsors = [
  {
    id: '1',
    name: 'Ahmad Firdaus',
    email: 'ahmad.firdaus@email.com',
    phone: '+60123456789',
    monthly_amount: 200,
    payment_method: 'bank_transfer',
    status: 'active',
    joined_date: '2024-01-01',
  },
  {
    id: '2',
    name: 'Siti Nurhaliza',
    email: 'siti.nur@email.com',
    phone: '+60198765432',
    monthly_amount: 250,
    payment_method: 'credit_card',
    status: 'active',
    joined_date: '2024-03-01',
  },
];

export const initialStaff = [
  {
    id: '1',
    name: 'Admin Syria Care',
    email: 'admin@syriacare.org',
    role: 'admin',
    department: 'Management',
    status: 'active',
  },
];

export const initialPayments = [
  {
    id: '1',
    sponsor_id: '1',
    orphan_id: '1',
    amount: 200,
    month: 11,
    year: 2026,
    payment_date: '2026-11-01',
    status: 'paid',
    reference_number: 'PAY-2026-11-001',
  },
  {
    id: '2',
    sponsor_id: '2',
    orphan_id: '2',
    amount: 250,
    month: 11,
    year: 2026,
    payment_date: null,
    status: 'pending',
    reference_number: null,
  },
];

export function getSponsorshipStatus(orphan) {
  if (!orphan.sponsorship_end) return 'active';
  const endDate = new Date(orphan.sponsorship_end);
  const today = new Date(TODAY);
  const daysLeft = Math.ceil((endDate - today) / (1000 * 60 * 60 * 24));

  if (daysLeft < 0) return 'inactive';
  if (daysLeft < 30) return 'expiring';
  return 'active';
}

export function sortOrphans(orphans, sortBy = 'name') {
  return [...orphans].sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name);
    if (sortBy === 'age') return a.age - b.age;
    if (sortBy === 'status') return a.status.localeCompare(b.status);
    return 0;
  });
}

export function addMonths(date, months) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().split('T')[0];
}

export function getReminders(payments) {
  const today = new Date(TODAY);
  const currentMonth = today.getMonth() + 1;
  const currentYear = today.getFullYear();

  return payments.filter(p => {
    if (p.status === 'paid') return false;
    if (p.year < currentYear) return true;
    if (p.year === currentYear && p.month <= currentMonth) return true;
    return false;
  });
}

export function reminderMessage(sponsor, orphan, month, year) {
  return `Assalamualaikum ${sponsor.name},\n\nIni adalah peringatan mesra untuk bayaran tajaan bulan ${month}/${year} bagi ${orphan.name}.\n\nJumlah: RM ${sponsor.monthly_amount}\n\nTerima kasih atas sokongan anda!`;
}
