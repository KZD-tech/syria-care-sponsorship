export function getCalendarDays(month) {
  const [year, monthIndex] = month.split('-').map(Number);
  const first = new Date(year, monthIndex - 1, 1);
  const daysInMonth = new Date(year, monthIndex, 0).getDate();
  return [...Array(first.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => {
    const day = index + 1;
    return { day, date: `${year}-${String(monthIndex).padStart(2, '0')}-${String(day).padStart(2, '0')}` };
  })];
}

export function getPaymentCalendarEvents(children, sponsor, payments, month, today) {
  const events = {};
  const add = (date, event) => {
    if (!date?.startsWith(month)) return;
    (events[date] ||= []).push(event);
  };
  children.forEach(child => {
    if (!child.startDate || !child.endDate) return;
    const dueDay = Number(child.startDate.slice(8, 10));
    const dueDate = `${month}-${String(dueDay).padStart(2, '0')}`;
    if (dueDate >= child.startDate && dueDate < child.endDate) {
      const paid = payments.some(p => p.orphanId === child.id && p.month === month);
      const graceDate = new Date(`${dueDate}T00:00:00`);
      graceDate.setDate(graceDate.getDate() + 7);
      const status = paid ? 'paid' : new Date(`${today}T00:00:00`) > graceDate ? 'overdue' : 'due';
      add(dueDate, { type: 'bill', child, status, label: `Bil ${child.name}` });
    }
  });
  payments.filter(p => p.sponsorId === sponsor.id && p.paidAt?.startsWith(month)).forEach(payment => {
    add(payment.paidAt, { type: 'payment', child: children.find(o => o.id === payment.orphanId), payment, status: 'paid', label: `Bayaran ${payment.orphanName}` });
  });
  return events;
}
