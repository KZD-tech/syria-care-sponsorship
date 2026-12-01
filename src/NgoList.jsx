import { useMemo, useState } from 'react';
import { Handshake, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import EmptyState from './ui/EmptyState.jsx';
import { validateNgo } from './ngo';

const BLANK = { code: '', name: '', fullName: '', country: '', area: '', contactPerson: '', phone: '', email: '', notes: '', active: true };

function NgoForm({ ngo, existing, onSave, onClose }) {
  const [form, setForm] = useState(ngo || BLANK);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key, value) => setForm(current => ({ ...current, [key]: value }));
  const submit = async e => {
    e.preventDefault();
    const err = validateNgo(form, existing);
    if (err) return setError(err);
    setBusy(true);
    const ok = await onSave({ ...form, code: form.code.trim().toUpperCase(), name: form.name.trim().toUpperCase() });
    setBusy(false);
    if (!ok) setError('Tidak dapat disimpan. Semak mesej di penjuru skrin.');
  };
  const field = (key, label, props = {}) => <label className="block text-xs font-semibold text-slate-600">{label}<input className="input mt-1.5" value={form[key] || ''} onChange={e => set(key, e.target.value)} {...props} /></label>;
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={ngo ? 'Kemas Kini NGO' : 'Tambah NGO'} className="modal-panel max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start justify-between"><div><h2 className="text-lg font-bold">{ngo ? 'Kemas Kini NGO' : 'Tambah NGO'}</h2><p className="mt-1 text-xs text-slate-500">Kod mesti unik. Menukar nama dikemas kini pada semua anak di bawah NGO ini.</p></div><button type="button" onClick={onClose} aria-label="Tutup" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
      <div className="grid gap-3 sm:grid-cols-2">{field('code', 'Kod NGO *', { required: true, autoFocus: true, placeholder: 'cth. NGO01', style: { textTransform: 'uppercase' } })}{field('name', 'Nama ringkas *', { required: true, placeholder: 'cth. ULFAH', style: { textTransform: 'uppercase' } })}</div>
      {field('fullName', 'Nama penuh organisasi')}
      <div className="grid gap-3 sm:grid-cols-2">{field('country', 'Negara')}{field('area', 'Kawasan')}{field('contactPerson', 'Orang hubungan')}{field('phone', 'Telefon')}{field('email', 'Emel', { type: 'email' })}</div>
      <label className="block text-xs font-semibold text-slate-600">Catatan<textarea className="input mt-1.5 min-h-20" value={form.notes || ''} onChange={e => set('notes', e.target.value)} /></label>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-600"><input type="checkbox" checked={!!form.active} onChange={e => set('active', e.target.checked)} />NGO aktif (boleh dipilih untuk anak baharu)</label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-600">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={onClose} className="btn btn-light">Batal</button><button disabled={busy} className="btn btn-primary">{busy ? 'Menyimpan...' : 'Simpan NGO'}</button></div>
    </form>
  </div>;
}

export default function NgoList({ ngos, orphans, canEdit, onSave, onDelete }) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | ngo
  const counts = useMemo(() => orphans.reduce((acc, o) => { if (o.ngoId) acc[o.ngoId] = (acc[o.ngoId] || 0) + 1; return acc; }, {}), [orphans]);
  const q = search.trim().toLowerCase();
  const visible = ngos.filter(n => !q || `${n.code} ${n.name} ${n.fullName} ${n.country} ${n.area} ${n.contactPerson}`.toLowerCase().includes(q));
  const th = 'px-5 py-3.5 font-semibold';
  const save = async form => { const ok = await onSave(form); if (ok) setEditing(null); return ok; };
  return <div className="fade-in space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-2 text-teal-600">Rakan kerjasama</p><h1 className="text-2xl font-bold sm:text-[28px]">Rakan NGO</h1><p className="mt-1.5 text-sm text-slate-500">Setiap NGO mempunyai kod unik. Anak yatim dipautkan kepada NGO melalui senarai ini.</p></div>
      {canEdit && <button onClick={() => setEditing('new')} className="btn btn-primary"><Plus size={17} />Tambah NGO</button>}</div>
    <div className="card p-4"><div className="relative"><Search size={17} className="absolute left-3 top-3 text-slate-400" /><input aria-label="Cari NGO" value={search} onChange={e => setSearch(e.target.value)} className="input !pl-10" placeholder="Cari kod, nama, negara, kawasan atau orang hubungan..." /></div></div>
    <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left">
      <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-400"><tr><th className={th}>Kod</th><th className={th}>NGO</th><th className={th}>Negara</th><th className={th}>Kawasan</th><th className={th}>Hubungan</th><th className={`${th} text-right`}>Anak yatim</th><th className={th}>Status</th>{canEdit && <th className={`${th} text-right`}>Tindakan</th>}</tr></thead>
      <tbody className="divide-y divide-slate-100">{visible.map(n => { const count = counts[n.id] || 0; return <tr key={n.id} className="hover:bg-slate-50/70">
        <td className="px-5 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">{n.code}</span></td>
        <td className="px-5 py-3.5"><p className="text-sm font-semibold text-slate-800">{n.name}</p>{n.fullName && <p className="mt-0.5 text-[11px] text-slate-400">{n.fullName}</p>}</td>
        <td className="px-5 py-3.5 text-xs text-slate-500">{n.country || <span className="text-slate-300">—</span>}</td>
        <td className="px-5 py-3.5 text-xs text-slate-500">{n.area || <span className="text-slate-300">—</span>}</td>
        <td className="px-5 py-3.5 text-xs text-slate-500">{n.contactPerson || <span className="text-slate-300">—</span>}{(n.phone || n.email) && <p className="mt-0.5 text-[11px] text-slate-400">{[n.phone, n.email].filter(Boolean).join(' · ')}</p>}</td>
        <td className="px-5 py-3.5 text-right text-sm font-semibold text-slate-700">{count}</td>
        <td className="px-5 py-3.5"><span className={`status ${n.active ? 'status-active' : 'status-inactive'}`}>{n.active ? 'Aktif' : 'Tidak aktif'}</span></td>
        {canEdit && <td className="px-5 py-3.5"><div className="flex justify-end gap-1"><button aria-label={`Kemas kini ${n.name}`} onClick={() => setEditing(n)} className="rounded-lg p-2 text-slate-400 hover:bg-teal-50 hover:text-teal-700"><Pencil size={15} /></button>
          <button aria-label={`Padam ${n.name}`} disabled={count > 0} title={count > 0 ? `Tidak boleh dipadam: ${count} anak masih di bawah NGO ini` : 'Padam NGO'} onClick={() => { if (window.confirm(`Padam NGO ${n.name} (${n.code})?`)) onDelete(n); }} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"><Trash2 size={15} /></button></div></td>}
      </tr>; })}</tbody></table></div>
      {!visible.length && <EmptyState icon={<Handshake size={22} strokeWidth={1.6} />} title={ngos.length ? 'Tiada NGO ditemui' : 'Belum ada NGO'} description={ngos.length ? 'Cuba tukar carian.' : 'Tambah NGO pertama untuk mula memautkan anak yatim.'} />}
      <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">{ngos.length} NGO · {orphans.filter(o => o.ngoId).length} anak dipautkan</div>
    </div>
    {editing && <NgoForm ngo={editing === 'new' ? null : editing} existing={ngos} onSave={save} onClose={() => setEditing(null)} />}
  </div>;
}
