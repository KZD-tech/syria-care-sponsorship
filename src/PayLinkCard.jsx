import { useEffect, useState } from 'react';
import { Copy, CreditCard, Loader2, Mail, MessageCircle } from 'lucide-react';
import { latestMandate, onlinePaymentsEnabled } from './payApi';
import { rm } from './pay';
import { normalizePhone, whatsappLink } from './whatsapp';

/** Admin: make a private pay link for this sponsor from the profile (no need to go through Peringatan), copy it or open it in WhatsApp. */
export default function PayLinkCard({ sponsor, canWrite, onCreate, onWhatsapp, whatsappEnabled = false, onEmail, emailEnabled = false }) {
  const [state, setState] = useState({ busy: false, link: '', error: '', copied: false });
  const [mandate, setMandate] = useState(null);
  const [wa, setWa] = useState({ busy: false, message: '', ok: false });
  const [mail, setMail] = useState({ busy: false, message: '', ok: false });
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
  const hasEmail = Boolean(String(sponsor.email || '').trim());
  const sendMail = async purpose => {
    setMail({ busy: true, message: '', ok: false });
    try {
      const r = await onEmail({ sponsor, link: state.link, purpose });
      const row = r?.results?.[0];
      setMail({ busy: false, ok: Boolean(r?.configured !== false && row?.ok), message: r?.configured === false ? 'Penghantaran emel belum disambungkan di pelayan.' : row?.ok ? 'Emel dihantar.' : (row?.error || 'Emel tidak dapat dihantar.') });
    } catch (e) { setMail({ busy: false, message: e.message, ok: false }); }
  };
  const message = `Assalamualaikum ${sponsor.name}, berikut pautan untuk membayar tajaan anak yatim secara dalam talian (FPX): ${state.link}`;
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
        {phone && whatsappEnabled && onWhatsapp && ['bayar', 'daftar'].map(purpose => <button key={purpose} type="button" disabled={wa.busy} onClick={async () => { setWa({ busy: true, message: '', ok: false }); try { const r = await onWhatsapp({ sponsor, link: state.link, purpose }); setWa({ busy: false, message: r.configured === false ? 'Penghantaran WhatsApp belum disambungkan di pelayan.' : r.ok ? 'Mesej WhatsApp dihantar.' : (r.error || 'Mesej tidak dapat dihantar.'), ok: Boolean(r.ok) }); } catch (e) { setWa({ busy: false, message: e.message, ok: false }); } }} className="btn btn-primary"><MessageCircle size={14} />{purpose === 'daftar' ? 'Hantar jemputan potongan bulanan' : 'Hantar pautan bayar'}</button>)}
        {hasEmail && emailEnabled && onEmail && ['bayar', 'daftar'].map(purpose => <button key={`mail-${purpose}`} type="button" disabled={mail.busy} onClick={() => sendMail(purpose)} className="btn btn-primary"><Mail size={14} />{purpose === 'daftar' ? 'Emel jemputan potongan bulanan' : 'Emel pautan bayar'}</button>)}
        {phone && <a href={whatsappLink(phone, message)} target="_blank" rel="noreferrer" className="btn btn-light"><MessageCircle size={14} />Hantar melalui WhatsApp</a>}
      </div>
      {mail.message && <p role={mail.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-xs ${mail.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>{mail.message}</p>}
      {wa.message && <p role={wa.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-xs ${wa.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>{wa.message}</p>}
    </div>}
  </section>;
}
