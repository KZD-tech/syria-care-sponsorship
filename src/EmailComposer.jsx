import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, Mail, X } from 'lucide-react';
import { previewEmail, reminderEmailData } from './emailApi';
import { reminderSubject, sponsorReminderMessage } from './reminders';
import { emailLink } from './whatsapp';
import { TODAY } from './domain';
import { PREVIEW_TOKEN, renewalLink } from './renewal';
import { onlinePaymentsEnabled } from './payApi';
import { payLink } from './pay';

/**
 * The reminder as a branded email: shows exactly what the sponsor will receive, then sends it from the system.
 * Until sending is switched on (Resend connected), the same dialog still previews the email and offers the plain-text
 * fallback in the admin's own mail app.
 */
export default function EmailComposer({ group, today = TODAY, emailEnabled = false, onSend, onFallbackSent, onClose, load = previewEmail }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [state, setState] = useState({ busy: false, done: false, message: '' });

  useEffect(() => {
    let alive = true;
    const asksRenewal = group.items.some(r => r.expiry && r.orphan.endDate);
    const asksPay = onlinePaymentsEnabled() && group.items.some(r => (r.payment === 'due' || r.payment === 'overdue') && !r.autoDebit);
    load({ kind: 'reminder', sponsorId: group.sponsor.id, data: reminderEmailData(group, today, { ...(asksRenewal ? { renewalLink: renewalLink(PREVIEW_TOKEN, window.location.origin) } : {}), ...(asksPay ? { payLink: payLink(PREVIEW_TOKEN, window.location.origin) } : {}) }) })
      .then(p => { if (alive) setPreview(p); })
      .catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [group, today, load]);

  const send = async () => {
    setState({ busy: true, done: false, message: '' });
    try {
      const result = await onSend([group]);
      const mine = result?.results?.[0];
      if (result?.configured === false) setState({ busy: false, done: false, message: 'Penghantaran emel belum disambungkan di pelayar. Lihat docs/email-resend.md.' });
      else if (mine?.ok) setState({ busy: false, done: true, message: 'Emel dihantar.' });
      else setState({ busy: false, done: false, message: mine?.error || 'Emel tidak dapat dihantar.' });
    } catch (e) { setState({ busy: false, done: false, message: e.message }); }
  };
  const fallback = emailLink(group.sponsor.email, reminderSubject(group, today), sponsorReminderMessage(group, today));

  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Peringatan emel" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="flex max-h-[92vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">Peringatan emel</h2><p className="mt-1 text-xs text-slate-400">Beginilah rupa emel yang akan diterima penaja.</p></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="mt-4 rounded-xl bg-slate-50 p-4 text-xs"><p><span className="text-slate-400">Kepada:</span> <span className="font-semibold">{group.sponsor.name}</span> &lt;{group.sponsor.email}&gt;</p><p className="mt-1"><span className="text-slate-400">Tajuk:</span> <span className="font-semibold">{preview?.subject || reminderSubject(group, today)}</span></p></div>
      <div className="mt-3 min-h-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        {!preview && !error && <p role="status" className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Menyediakan pratonton...</p>}
        {error && <p role="alert" className="m-4 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">Pratonton tidak dapat dimuatkan: {error}. Anda masih boleh menggunakan aplikasi emel sendiri di bawah.</p>}
        {preview && <iframe title="Pratonton emel" sandbox="" srcDoc={preview.html} className="h-[46vh] w-full bg-white" />}
      </div>
      {state.message && <p role={state.done ? 'status' : 'alert'} className={`mt-3 rounded-lg p-3 text-xs ${state.done ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{state.message}</p>}
      {group.items.some(r => r.expiry) && <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Pautan jawapan dalam pratonton ialah contoh. Pautan peribadi yang sebenar dijana apabila emel dihantar.</p>}
      {!emailEnabled && <p className="mt-3 text-[11px] leading-relaxed text-slate-400">Penghantaran terus dari sistem akan aktif selepas Resend disambungkan. Buat masa ini, emel teks biasa boleh dibuka dalam aplikasi emel anda.</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} className="btn btn-light text-xs">{state.done ? 'Tutup' : 'Batal'}</button>
        {emailEnabled
          ? !state.done && <button type="button" disabled={state.busy || !preview} onClick={send} className="btn btn-primary text-xs disabled:opacity-50">{state.busy ? <Loader2 size={15} className="animate-spin" /> : <Mail size={15} />}Hantar emel</button>
          : <a href={fallback} target="_blank" rel="noopener noreferrer" onClick={() => onFallbackSent?.()} className="btn btn-primary text-xs"><Mail size={15} />Buka dalam aplikasi emel<ExternalLink size={13} /></a>}
      </div>
    </div>
  </div>;
}
