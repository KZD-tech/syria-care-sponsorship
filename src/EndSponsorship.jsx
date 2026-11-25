import { useState } from 'react';
import { UserRoundX } from 'lucide-react';
import { END_REASONS, validateEnd } from './sponsorshipEnd';
import { TODAY } from './domain';

/** Stop a child's sponsorship: when, why, and a short note. Payments, reports and signed documents are kept. */
export default function EndSponsorshipForm({ orphan, sponsorName, onSave, onClose }) {
  const [date, setDate] = useState(TODAY);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    const problem = validateEnd({ date, reason, note }, { today: TODAY, startDate: orphan.startDate });
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    const ok = await onSave({ date, reason, note: note.trim() });
    setBusy(false);
    if (!ok) setError('Tajaan tidak dapat dihentikan. Semak mesej ralat dan cuba lagi.');
  };

  return <form onSubmit={submit} className="space-y-4" noValidate>
    <div className="rounded-xl bg-slate-50 p-4"><p className="text-sm font-semibold">{orphan.name}</p><p className="mt-1 text-xs text-slate-500">{orphan.scCode || orphan.id} · ditaja oleh {sponsorName || 'penaja'}</p></div>
    <label className="block text-xs font-semibold text-slate-600">Tarikh berhenti<input aria-label="Tarikh berhenti" type="date" required max={TODAY} className="input mt-1.5" value={date} onChange={e => setDate(e.target.value)} /></label>
    <label className="block text-xs font-semibold text-slate-600">Sebab<select aria-label="Sebab berhenti" required className="input mt-1.5" value={reason} onChange={e => setReason(e.target.value)}><option value="">Pilih sebab...</option>{END_REASONS.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
    <label className="block text-xs font-semibold text-slate-600">Catatan <span className="font-normal text-slate-400">(pilihan)</span><textarea aria-label="Catatan" rows={3} maxLength={300} className="input mt-1.5 font-normal" value={note} onChange={e => setNote(e.target.value)} /></label>
    <ul className="space-y-1 rounded-lg bg-teal-50 p-3 text-[11px] leading-relaxed text-teal-800">
      <li>Anak ini menjadi <strong>Belum ditaja</strong> dan tidak lagi menerima peringatan bayaran.</li>
      <li>Rekod bayaran, laporan dan sejarah penajaan <strong>kekal</strong>.</li>
      <li>Pautan persetujuan yang belum ditandatangan dibatalkan.</li>
    </ul>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}
    <div className="flex justify-end gap-2"><button type="button" className="btn btn-light" onClick={onClose}>Batal</button><button disabled={busy} className="btn btn-primary"><UserRoundX size={16} />{busy ? 'Menyimpan...' : 'Henti Tajaan'}</button></div>
  </form>;
}
