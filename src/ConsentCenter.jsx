import ConfirmDialog from './ui/ConfirmDialog.jsx';
import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, FileSignature, Link2, Mail, MessageCircle, Search, X } from 'lucide-react';
import { CONSENT_LABEL, activeConsent, consentLink, consentMessage, consentStatus, consentSubject, longDate, signedConsent } from './consent';
import { emailLink, formatPhone, normalizePhone, whatsappLink } from './whatsapp';
import { paginate } from './masterlistStats';
import Pagination from './ui/Pagination.jsx';
import SegmentedControl from './ui/SegmentedControl.jsx';

const TONE = { none: 'bg-slate-100 text-slate-600', pending: 'bg-amber-50 text-amber-700', signed: 'bg-emerald-50 text-emerald-700', expired: 'bg-rose-50 text-rose-600', revoked: 'bg-slate-100 text-slate-500' };
const day = iso => (iso ? longDate(iso) : '');
const PAGE = 15;

function StatusBadge({ status }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${TONE[status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" />{CONSENT_LABEL[status]}</span>;
}

/** Shown once after a link is created: copy it or send it by WhatsApp / email. The plain link is not stored anywhere. */
export function LinkDialog({ orphan, sponsor, created, emailEnabled = false, onEmail, whatsappEnabled = false, onWhatsapp, onClose }) {
  const [mail, setMail] = useState({ busy: false, message: '', ok: false });
  const [wa, setWa] = useState({ busy: false, message: '', ok: false });
  const link = consentLink(created.token, window.location.origin);
  const message = consentMessage({ sponsor, orphan, link, expiresAt: created.expires_at });
  const phone = normalizePhone(sponsor.phone);
  const [copied, setCopied] = useState('');
  const copy = async (what, text) => { try { await navigator.clipboard.writeText(text); setCopied(what); setTimeout(() => setCopied(''), 2000); } catch { /* clipboard blocked */ } };
  return <div className="fixed inset-0 z-50 grid place-items-center bg-slate-900/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Pautan tandatangan" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><Check size={20} /></span><div><h2 className="text-lg font-bold">Pautan sedia dihantar</h2><p className="text-xs text-slate-400">{orphan.name} · {sponsor.name}</p></div></div><button onClick={onClose} aria-label="Tutup" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">Pautan ini hanya dipaparkan <strong>sekali</strong> dan sah sehingga <strong>{day(created.expires_at)}</strong>. Jika hilang, jana pautan baharu (pautan lama dibatalkan).</p>
      <label className="mt-4 block text-xs font-semibold text-slate-600">Pautan<div className="mt-1.5 flex gap-2"><input readOnly aria-label="Pautan tandatangan" value={link} onFocus={e => e.target.select()} className="input !py-2 text-xs" /><button type="button" onClick={() => copy('link', link)} className="btn btn-light shrink-0 !px-3 text-xs"><Copy size={14} />{copied === 'link' ? 'Disalin' : 'Salin'}</button></div></label>
      <label className="mt-4 block text-xs font-semibold text-slate-600">Mesej<textarea readOnly aria-label="Mesej kepada penaja" value={message} rows={9} className="input mt-1.5 bg-white text-[12px] font-normal leading-relaxed" /></label>
      {wa.message && <p role={wa.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg p-3 text-xs ${wa.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{wa.message}</p>}
      {mail.message && <p role={mail.ok ? 'status' : 'alert'} className={`mt-3 rounded-lg p-3 text-xs ${mail.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{mail.message}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => copy('msg', message)} className="btn btn-light text-xs"><Copy size={14} />{copied === 'msg' ? 'Disalin' : 'Salin mesej'}</button>
        {sponsor.email && emailEnabled && onEmail && <button type="button" disabled={mail.busy || mail.ok} onClick={async () => { setMail({ busy: true, message: '', ok: false }); try { const r = await onEmail({ sponsor, orphan, link, expiresAt: created.expires_at }); const one = r?.results?.[0]; setMail(r?.configured === false ? { busy: false, message: 'Penghantaran emel belum disambungkan di pelayan.', ok: false } : one?.ok ? { busy: false, message: `Emel dihantar kepada ${sponsor.email}.`, ok: true } : { busy: false, message: one?.error || 'Emel tidak dapat dihantar.', ok: false }); } catch (e) { setMail({ busy: false, message: e.message, ok: false }); } }} className="btn btn-primary text-xs disabled:opacity-60"><Mail size={14} />{mail.ok ? 'Emel dihantar' : 'Hantar emel berjenama'}</button>}
        {sponsor.email && <a href={emailLink(sponsor.email, consentSubject(orphan), message)} target="_blank" rel="noopener noreferrer" className="btn btn-light text-xs"><Mail size={14} />Emel</a>}
        {phone && whatsappEnabled && onWhatsapp && <button type="button" disabled={wa.busy || wa.ok} onClick={async () => { setWa({ busy: true, message: '', ok: false }); try { const r = await onWhatsapp({ sponsor, orphan, link, expiresAt: created.expires_at }); setWa({ busy: false, message: r.configured === false ? 'Penghantaran WhatsApp belum disambungkan di pelayan.' : r.ok ? `Mesej WhatsApp dihantar kepada ${formatPhone(phone)}.` : (r.error || 'Mesej tidak dapat dihantar.'), ok: Boolean(r.ok) }); } catch (e) { setWa({ busy: false, message: e.message, ok: false }); } }} className="btn btn-primary text-xs disabled:opacity-60"><MessageCircle size={14} />{wa.ok ? 'WhatsApp dihantar' : 'Hantar melalui sistem'}</button>}
        {phone
          ? <a href={whatsappLink(phone, message)} target="_blank" rel="noopener noreferrer" className="btn btn-primary text-xs"><MessageCircle size={14} />WhatsApp {formatPhone(phone)}<ExternalLink size={12} /></a>
          : <span className="self-center text-[11px] text-amber-700">Tiada nombor WhatsApp yang sah untuk penaja ini.</span>}
      </div>
    </div>
  </div>;
}

/** Digital sponsor consent: create a signing link per child, watch who has signed, open the signed PDF. */
export default function ConsentCenter({ orphans, sponsors, focusId = '', onCreate, onRevoke, onViewPdf, onEmail, emailEnabled = false, onWhatsapp, whatsappEnabled = false, now = Date.now() }) {
  const sponsorsById = useMemo(() => new Map(sponsors.map(s => [s.id, s])), [sponsors]);
  const rows = useMemo(() => orphans.filter(o => o.sponsorId && sponsorsById.has(o.sponsorId)).map(o => ({ orphan: o, sponsor: sponsorsById.get(o.sponsorId), consent: activeConsent(o), status: consentStatus(activeConsent(o), now), previous: signedConsent(o) })), [orphans, sponsorsById, now]);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState(focusId);
  const [page, setPage] = useState({ key: '', n: 1 });
  const [busy, setBusy] = useState('');
  const [again, setAgain] = useState(null); // the row being asked to sign again, while the confirmation is open
  const [created, setCreated] = useState(null);

  const count = status => rows.filter(r => r.status === status).length;
  const tiles = [['Belum dihantar', count('none')], ['Menunggu tandatangan', count('pending')], ['Ditandatangani', count('signed')], ['Tamat atau dibatalkan', count('expired') + count('revoked')]];
  const q = query.trim().toLowerCase();
  const visible = rows.filter(r => (filter === 'all' || (filter === 'closed' ? r.status === 'expired' || r.status === 'revoked' : r.status === filter))
    && (!q || `${r.orphan.name} ${r.orphan.id} ${r.orphan.scCode || ''} ${r.sponsor.name}`.toLowerCase().includes(q)));
  const key = `${filter}|${q}`;
  const view = paginate(visible, page.key === key ? page.n : 1, PAGE);

  const create = async row => {
    setBusy(row.orphan.id);
    const result = await onCreate(row.orphan, row.sponsor);
    setBusy('');
    if (result) setCreated({ orphan: row.orphan, sponsor: row.sponsor, result });
  };
  const revoke = async row => { setBusy(row.orphan.id); await onRevoke(row.orphan); setBusy(''); };
  const open = async (row, consent) => { setBusy(row.orphan.id); await onViewPdf(row.orphan, consent); setBusy(''); };
  const askAgain = row => setAgain(row);

  const filters = [{ value: 'all', label: 'Semua', count: rows.length }, { value: 'none', label: 'Belum dihantar', count: count('none') }, { value: 'pending', label: 'Menunggu', count: count('pending') }, { value: 'signed', label: 'Ditandatangani', count: count('signed') }, { value: 'closed', label: 'Tamat / batal', count: count('expired') + count('revoked') }];

  return <div className="fade-in space-y-5">
    <div><p className="eyebrow mb-2 text-teal-600">Dokumen dan persetujuan</p><h1 className="text-2xl font-bold sm:text-[28px]">Surat Persetujuan</h1><p className="mt-1.5 text-sm text-slate-500">Hantar pautan kepada penaja untuk menyemak profil anak dan menandatangan secara digital. Penaja tidak perlu akaun.</p></div>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(([label, value]) => <div key={label} className="card p-4 sm:p-5"><FileSignature size={18} className="text-teal-600" /><p className="mt-3 text-2xl font-bold">{value}</p><p className="mt-1 text-[11px] text-slate-500 sm:text-xs">{label}</p></div>)}</div>
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
        <SegmentedControl label="Tapis status persetujuan" value={filter} onValueChange={setFilter} options={filters} />
        <div className="relative"><Search size={16} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari persetujuan" className="input w-60 !pl-9" placeholder="Cari anak atau penaja..." value={query} onChange={e => setQuery(e.target.value)} /></div>
      </div>
      <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">Anak yatim</th><th className="px-5 py-3">Penaja</th><th className="px-5 py-3">Status</th><th className="px-5 py-3 text-right">Tindakan</th></tr></thead>
        <tbody className="divide-y divide-slate-100">{view.rows.map(r => {
          const c = r.consent; const working = busy === r.orphan.id;
          return <tr key={r.orphan.id} className="hover:bg-slate-50/60">
            <td className="px-5 py-3.5"><p className="text-sm font-semibold text-slate-800">{r.orphan.name}</p><p className="text-[11px] text-slate-400">{r.orphan.scCode || r.orphan.id}</p></td>
            <td className="px-5 py-3.5 text-xs text-slate-600">{r.sponsor.name}</td>
            <td className="px-5 py-3.5"><StatusBadge status={r.status} />
              <p className="mt-1 text-[11px] text-slate-400">{r.status === 'signed' ? `${c.signerName}, ${day(c.signedAt)}` : r.status === 'pending' ? `Sah sehingga ${day(c.expiresAt)}` : r.status === 'expired' ? `Tamat ${day(c.expiresAt)}` : ''}</p>
              {r.status !== 'signed' && r.previous && <p className="mt-1 text-[11px] text-emerald-700">Tandatangan terdahulu: {r.previous.signerName}, {day(r.previous.signedAt)} <button type="button" onClick={() => open(r, r.previous)} className="font-semibold underline">Lihat PDF</button></p>}</td>
            <td className="px-5 py-3.5"><div className="flex flex-wrap justify-end gap-2">
              {r.status === 'signed' && <><button onClick={() => open(r, c)} disabled={working} className="btn btn-primary !px-3 !py-2 text-xs"><FileSignature size={14} />Lihat PDF</button><button onClick={() => askAgain(r)} disabled={working} className="btn btn-light !px-3 !py-2 text-xs">Minta semula</button></>}
              {r.status !== 'signed' && <button onClick={() => create(r)} disabled={working} className={`btn !px-3 !py-2 text-xs ${r.status === 'pending' ? 'btn-light' : 'btn-primary'}`}><Link2 size={14} />{r.status === 'pending' ? 'Pautan baharu' : 'Jana pautan'}</button>}
              {r.status === 'pending' && <button onClick={() => revoke(r)} disabled={working} className="btn !px-3 !py-2 text-xs text-rose-600 hover:bg-rose-50">Batalkan</button>}
            </div></td>
          </tr>;
        })}</tbody></table></div>
      {!visible.length && <p className="p-10 text-center text-sm text-slate-400">{rows.length ? 'Tiada rekod untuk penapis ini.' : 'Belum ada anak yang dipadankan dengan penaja.'}</p>}
      {visible.length > PAGE && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3"><p className="text-[11px] text-slate-400">Menunjukkan {view.from}–{view.to} daripada {visible.length}</p><Pagination page={view.page} pageCount={view.pages} onPageChange={n => setPage({ key, n })} label="Halaman persetujuan" /></div>}
    </div>
    {created && <LinkDialog orphan={created.orphan} sponsor={created.sponsor} created={created.result} emailEnabled={emailEnabled} onEmail={onEmail} whatsappEnabled={whatsappEnabled} onWhatsapp={onWhatsapp} onClose={() => setCreated(null)} />}
    {again && <ConfirmDialog title="Minta penaja menandatangan semula?" message="Rekod bertandatangan sedia ada kekal tersimpan dan boleh dibuka semula. Pautan baharu akan dijana." confirmLabel="Jana pautan baharu" onConfirm={() => { const row = again; setAgain(null); create(row); }} onCancel={() => setAgain(null)} />}
  </div>;
}
