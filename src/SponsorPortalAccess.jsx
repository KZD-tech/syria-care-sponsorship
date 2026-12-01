import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Loader2, Mail } from 'lucide-react';
import { loadPortalStatus, portalAction, portalState } from './portalApi';
import ConfirmDialog from './ui/ConfirmDialog.jsx';

const STATES = {
  none: ['Belum dijemput', 'bg-slate-100 text-slate-600', 'Penaja belum mempunyai akses log masuk.'],
  invited: ['Dijemput', 'bg-amber-50 text-amber-700', 'Emel jemputan telah dihantar. Penaja belum log masuk.'],
  active: ['Aktif', 'bg-emerald-50 text-emerald-700', 'Penaja sudah log masuk ke portal.'],
  disabled: ['Dinyahaktif', 'bg-rose-50 text-rose-700', 'Akses dihentikan. Jemput semula untuk membuka akses.'],
};
const when = iso => (iso ? new Date(iso).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Staff-only card on the sponsor profile: invite the sponsor to the portal, resend, or switch access off. */
export default function SponsorPortalAccess({ sponsor, onNotify, load = loadPortalStatus, act = portalAction }) {
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState('');
  const [askRevoke, setAskRevoke] = useState(null); // the "done" text while the confirmation is open
  const [error, setError] = useState('');

  const refresh = useCallback(() => load(sponsor.id).then(setInfo).catch(() => setInfo({})), [load, sponsor.id]);
  useEffect(() => { refresh(); }, [refresh]);

  const run = async (action, doneText) => {
    setBusy(action); setError('');
    try { await act(action, sponsor.id); onNotify?.(doneText); await refresh(); } catch (e) { setError(e.message); }
    setBusy('');
  };

  const state = portalState(info || {});
  const [label, tone, note] = STATES[state];
  const hasEmail = Boolean(String(sponsor.email || '').trim());
  const button = (action, text, doneText, cls = 'btn btn-light') => <button type="button" disabled={Boolean(busy)} onClick={() => (action === 'revoke' ? setAskRevoke(doneText) : run(action, doneText))} className={`${cls} text-xs`}>{busy === action ? <Loader2 size={14} className="animate-spin" /> : null}{text}</button>;

  return <section className="card p-5 sm:p-6" aria-label="Akses portal penaja">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-2"><KeyRound size={18} className="mt-0.5 text-teal-600" /><div>
        <h2 className="text-sm font-bold">Akses Portal Penaja</h2>
        <p className="mt-1 text-xs text-slate-400">{info === null ? 'Menyemak...' : note}</p>
        {info?.invitedAt && state !== 'none' && <p className="mt-1 text-[11px] text-slate-400">Jemputan terakhir: {when(info.invitedAt)}{info.lastSignInAt ? ` · Log masuk terakhir: ${when(info.lastSignInAt)}` : ''}</p>}
      </div></div>
      {info !== null && <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{label}</span>}
    </div>
    {!hasEmail && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">Tambah emel penaja dahulu. Jemputan dihantar ke emel pada rekod ini.</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    {info !== null && <div className="mt-4 flex flex-wrap gap-2">
      {state === 'none' && hasEmail && button('invite', <><Mail size={14} />Jemput ke portal</>, `Jemputan dihantar kepada ${sponsor.email}.`, 'btn btn-primary')}
      {(state === 'invited' || state === 'active') && hasEmail && button('resend', state === 'active' ? 'Hantar pautan set semula kata laluan' : 'Hantar semula jemputan', 'Emel dihantar semula.')}
      {state === 'disabled' && hasEmail && button('resend', 'Aktifkan semula dan jemput', 'Akses diaktifkan semula dan emel dihantar.', 'btn btn-primary')}
      {(state === 'invited' || state === 'active') && button('revoke', 'Nyahaktifkan akses', 'Akses portal dinyahaktifkan.', 'btn btn-light text-rose-600')}
    </div>}
    {askRevoke && <ConfirmDialog tone="danger" title={`Nyahaktifkan akses portal ${sponsor.name}?`} message="Mereka tidak boleh log masuk sehingga dijemput semula." confirmLabel="Nyahaktifkan akses" onConfirm={() => { const text = askRevoke; setAskRevoke(null); run('revoke', text); }} onCancel={() => setAskRevoke(null)} />}
  </section>;
}
