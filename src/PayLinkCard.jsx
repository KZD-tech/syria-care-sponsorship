import { useEffect, useState } from 'react';
import { Copy, CreditCard, Loader2, MessageCircle } from 'lucide-react';
import { latestMandate, onlinePaymentsEnabled } from './payApi';
import { rm } from './pay';
import { normalizePhone, whatsappLink } from './whatsapp';

/** Admin: make a private pay link for this sponsor from the profile (no need to go through Peringatan), copy it or open it in WhatsApp. */
export default function PayLinkCard({ sponsor, canWrite, onCreate }) {
  const [state, setState] = useState({ busy: false, link: '', error: '', copied: false });
  const [mandate, setMandate] = useState(null);
  useEffect(() => {
    if (!canWrite || !sponsor?.id) return undefined;
    let stop = false;
    Promise.resolve(latestMandate(sponsor.id)).then(m => { if (!stop) setMandate(m); }).catch(() => {});
    return () => { stop = true; };
  }, [canWrite, sponsor?.id]);
  if (!canWrite) return null;
  const enabled = onlinePaymentsEnabled();
  const make = async () => {
    setState(s => ({ ...s, busy: true, error: '', copied: false }));
    try { setState({ busy: false, link: await onCreate(sponsor), error: '', copied: false }); }
    catch (e) { setState({ busy: false, link: '', error: e.message || 'Pautan tidak dapat dijana.', copied: false }); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(state.link); setState(s => ({ ...s, copied: true })); } catch { /* the field below can be copied by hand */ } };
  const phone = normalizePhone(sponsor.phone);
  const message = `Assalamualaikum ${sponsor.name}, berikut pautan untuk membayar tajaan anak yatim secara dalam talian (FPX, DuitNow atau kad): ${state.link}`;
  return <section className="card p-5" aria-label="Pautan bayaran dalam talian">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3"><CreditCard size={20} className="mt-0.5 text-[#135d6f]" /><div><h2 className="text-sm font-bold text-slate-800">Pautan bayaran dalam talian</h2><p className="mt-0.5 text-xs leading-relaxed text-slate-500">Penaja membayar bulan yang belum dijelaskan melalui Bayarcash. Pautan sah 30 hari dan menggantikan pautan lama.</p></div></div>
      <button type="button" onClick={make} disabled={!enabled || state.busy} className="btn btn-primary">{state.busy ? <><Loader2 size={15} className="animate-spin" />Menjana…</> : 'Jana pautan'}</button>
    </div>
    {mandate && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600" data-testid="mandate-status">Potongan bulanan (Direct Debit): <strong>{{ created: 'belum disahkan', waiting: 'menunggu kelulusan bank', active: 'aktif', failed: 'pendaftaran gagal', ended: 'tidak aktif' }[mandate.status] || mandate.status}</strong>, {rm(mandate.amount)} sebulan.{mandate.status === 'failed' && mandate.last_error ? ` ${mandate.last_error}` : ''}</p>}
    {!enabled && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-700">Bayaran dalam talian belum dihidupkan pada laman ini. Tetapkan <code>VITE_ONLINE_PAYMENTS=true</code> di Vercel dan deploy semula.</p>}
    {state.error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-600">{state.error}</p>}
    {state.link && <div className="mt-3 space-y-2">
      <input readOnly aria-label="Pautan bayaran" value={state.link} onFocus={e => e.target.select()} className="input w-full text-xs" />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="btn btn-light"><Copy size={14} />{state.copied ? 'Disalin' : 'Salin pautan'}</button>
        {phone && <a href={whatsappLink(phone, message)} target="_blank" rel="noreferrer" className="btn btn-light"><MessageCircle size={14} />Hantar melalui WhatsApp</a>}
      </div>
    </div>}
  </section>;
}
