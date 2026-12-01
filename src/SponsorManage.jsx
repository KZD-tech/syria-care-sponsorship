import { useEffect, useState } from 'react';
import { Archive, Loader2, Trash2, UserCheck } from 'lucide-react';
import { fetchSponsorUsage } from './dbWrite';
import ConfirmDialog from './ui/ConfirmDialog.jsx';

const LABELS = { children: 'anak tajaan', payments: 'rekod bayaran', history: 'rekod sejarah tajaan', consents: 'surat persetujuan', notes: 'catatan' };

/** What still refers to a sponsor, as a sentence ('' when nothing does). */
export function usageText(usage) {
  return Object.entries(LABELS).filter(([key]) => Number(usage?.[key]) > 0).map(([key, label]) => `${usage[key]} ${label}`).join(', ');
}

/** Staff-only card on the sponsor profile: disable or re-enable a sponsor, or delete one that has no records at all. */
export default function SponsorManage({ sponsor, canDelete, onSetActive, onDelete, loadUsage = fetchSponsorUsage }) {
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const active = sponsor.active !== false;

  useEffect(() => { let alive = true; loadUsage(sponsor.id).then(u => { if (alive) setUsage(u || {}); }).catch(() => { if (alive) setUsage(undefined); }); return () => { alive = false; }; }, [loadUsage, sponsor.id]);

  const used = usageText(usage);
  const empty = usage !== null && usage !== undefined && !used;

  const run = async (kind, action) => { setBusy(kind); setError(''); try { await action(); } catch (e) { setError(e.message); } setBusy(''); };
  const [ask, setAsk] = useState(null); // 'toggle' | 'delete': which confirmation is open
  const toggle = () => setAsk('toggle');
  const remove = () => setAsk('delete');
  const confirmed = () => { const kind = ask; setAsk(null); if (kind === 'toggle') run('toggle', () => onSetActive(sponsor, !active)); else run('delete', () => onDelete(sponsor)); };

  return <section className="card p-5 sm:p-6" aria-label="Urus penaja">
    <div className="flex items-start gap-2"><Archive size={18} className="mt-0.5 text-slate-500" /><div>
      <h2 className="text-sm font-bold">Urus Penaja</h2>
      <p className="mt-1 text-xs text-slate-400">{usage === null ? 'Menyemak rekod...' : used ? `Penaja ini mempunyai ${used}. Rekod ini kekal, jadi penaja hanya boleh dinyahaktifkan.` : usage === undefined ? 'Rekod penaja tidak dapat disemak sekarang.' : 'Tiada sebarang rekod dipautkan kepada penaja ini.'}</p>
    </div></div>
    {!active && <p className="mt-3 rounded-lg bg-slate-100 p-3 text-xs text-slate-600">Penaja ini dinyahaktifkan: tidak boleh log masuk dan tidak boleh dipilih untuk anak baharu.</p>}
    {error && <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" disabled={Boolean(busy)} onClick={toggle} className="btn btn-light text-xs">{busy === 'toggle' ? <Loader2 size={14} className="animate-spin" /> : active ? <Archive size={14} /> : <UserCheck size={14} />}{active ? 'Nyahaktifkan penaja' : 'Aktifkan semula'}</button>
      {canDelete && <button type="button" disabled={!empty || Boolean(busy)} onClick={remove} title={empty ? undefined : 'Hanya penaja tanpa sebarang rekod boleh dipadam'} className="btn btn-light text-xs text-rose-600 disabled:cursor-not-allowed disabled:opacity-40">{busy === 'delete' ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}Padam penaja</button>}
    </div>
    {canDelete && !empty && usage !== null && <p className="mt-2 text-[11px] text-slate-400">Padam hanya tersedia untuk penaja tanpa anak, bayaran, sejarah, surat persetujuan atau catatan.</p>}
    {!canDelete && <p className="mt-2 text-[11px] text-slate-400">Hanya admin utama boleh memadam penaja.</p>}
    {ask === 'toggle' && <ConfirmDialog title={active ? `Nyahaktifkan ${sponsor.name}?` : `Aktifkan semula ${sponsor.name}?`} message={active ? 'Penaja tidak boleh log masuk dan tidak boleh dipilih untuk anak baharu. Semua rekod kekal.' : 'Penaja boleh log masuk semula dan dipilih untuk anak baharu.'} confirmLabel={active ? 'Nyahaktifkan' : 'Aktifkan semula'} onConfirm={confirmed} onCancel={() => setAsk(null)} />}
    {ask === 'delete' && <ConfirmDialog tone="danger" title={`Padam ${sponsor.name}?`} message="Penaja ini akan dipadam secara kekal. Tindakan ini tidak boleh dibatalkan." confirmLabel="Padam penaja" onConfirm={confirmed} onCancel={() => setAsk(null)} />}
  </section>;
}
