import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BarChart3, Bell, ChartColumn, ChevronLeft, ChevronRight, FileSignature, GraduationCap, Handshake, History, HeartHandshake, LayoutDashboard, LogOut, MessageSquareText, ShieldCheck, UserCog, UserRound, Users, WalletCards, X } from 'lucide-react';
import { motionTokens } from './ui/motionTokens';
import { SIDEBAR_WIDTH, useIsDesktop } from './sidebarState';

/** Menu grouped like the work flows: daily lists, money, analysis and documents, administration. */
function sidebarGroups({ role, canManage }) {
  if (role !== 'admin') {
    return [{ label: 'Menu utama', items: [
      { id: 'dashboard', label: 'Papan Pemuka', icon: LayoutDashboard },
      { id: 'orphans', label: 'Anak Tajaan Saya', icon: Users },
      { id: 'myPayments', label: 'Sejarah Transaksi', icon: WalletCards },
      { id: 'myProfile', label: 'Profil Saya', icon: UserRound },
      { id: 'updates', label: 'Laporan Perkembangan', icon: GraduationCap },
    ] }];
  }
  return [
    { label: 'Menu utama', items: [
      { id: 'dashboard', label: 'Papan Pemuka', icon: LayoutDashboard },
      { id: 'orphans', label: 'Anak Yatim', icon: Users },
      { id: 'sponsors', label: 'Penaja', icon: HeartHandshake },
      { id: 'ngos', label: 'Rakan NGO', icon: Handshake },
    ] },
    { label: 'Kewangan', items: [
      { id: 'payments', label: 'Bayaran Bulanan', icon: WalletCards },
      { id: 'reminders', label: 'Peringatan', icon: Bell },
      { id: 'annualReport', label: 'Laporan Tahunan', icon: BarChart3 },
    ] },
    { label: 'Data dan dokumen', items: [
      { id: 'analytics', label: 'Analisis Masterlist', icon: ChartColumn },
      { id: 'updates', label: 'Laporan Perkembangan', icon: GraduationCap },
      { id: 'consents', label: 'Surat Persetujuan', icon: FileSignature },
    ] },
    ...(canManage ? [{ label: 'Pentadbiran', items: [{ id: 'staff', label: 'Pasukan Syria Care', icon: UserCog }, { id: 'activityLog', label: 'Log Aktiviti', icon: History }, { id: 'messageTemplates', label: 'Ayat Notifikasi', icon: MessageSquareText }] }] : []),
  ];
}

/**
 * Floating side panel. On desktop it collapses to an icon rail (labels appear as tooltips); on mobile it is a drawer.
 * `collapsed` is the saved preference; the drawer ignores it.
 */
export default function Sidebar({ page, setPage, role, open, close, onLogout, collapsed = false, onToggle, reminderCount = 0, canManage = true, userName = 'Admin Syria Care', sponsorName = '' }) {
  const reduce = useReducedMotion();
  const desktop = useIsDesktop();
  const rail = collapsed && desktop;
  const [tip, setTip] = useState(null);
  const groups = sidebarGroups({ role, canManage });
  const name = role === 'admin' ? userName : sponsorName;
  const showTip = (label, el) => { if (!rail) return; const r = el.getBoundingClientRect(); setTip({ label, top: r.top + r.height / 2, left: r.right + 12 }); };
  const hideTip = () => setTip(null);

  return <>
    <div onClick={close} className={`fixed inset-0 z-30 bg-slate-900/30 md:hidden ${open ? '' : 'hidden'}`} />
    <div className={`fixed z-40 transition-[transform,width] duration-200 ease-out motion-reduce:transition-none max-md:inset-y-0 max-md:left-0 max-md:w-[280px] md:bottom-3 md:left-3 md:top-3 md:translate-x-0 ${open ? 'translate-x-0' : 'max-md:-translate-x-full'}`}
      style={desktop ? { width: rail ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded } : undefined}>
      <aside aria-label="Menu utama" className="flex h-full flex-col overflow-hidden border border-slate-200/80 bg-white shadow-[0_8px_30px_-12px_rgba(19,93,111,.25)] max-md:rounded-r-2xl md:rounded-2xl">
        <div className={`flex shrink-0 items-center bg-[#f1f6f7] [@media(max-height:860px)]:py-3 ${rail ? 'justify-center px-3 py-5' : 'justify-between px-5 py-5'}`}>
          {rail
            ? <span className="grid h-[46px] w-[46px] place-items-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70"><img src="/syria-care-mark.png" alt="Syria Care" className="h-8 w-8 object-contain" /></span>
            : <div className="min-w-0"><img src="/syria-care-logo.png" alt="Syria Care" className="h-auto w-[168px] max-w-full" /><p className="mt-1.5 text-[9px] font-semibold tracking-[.14em] text-slate-400">SISTEM PENGURUSAN TAJAAN</p></div>}
          {!rail && <button className="text-slate-500 md:hidden" onClick={close} aria-label="Tutup menu"><X size={20} /></button>}
        </div>

        <nav className={`min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3 pt-3 ${rail ? 'px-3' : 'px-3'}`}>
          {groups.map((group, gi) => <div key={group.label} className={gi ? (rail ? 'mt-3 border-t border-slate-200/80 pt-3' : 'mt-2') : ''}>
            {!rail && <p className="eyebrow mb-1.5 mt-2 px-3">{group.label}</p>}
            <div className="space-y-0.5">{group.items.map(({ id, label, icon: Icon }) => {
              const active = page === id;
              const badge = id === 'reminders' && reminderCount > 0 ? reminderCount : 0;
              return <button key={id} onClick={() => { setPage(id); close(); }} aria-current={active ? 'page' : undefined} aria-label={rail ? label : undefined}
                onMouseEnter={e => showTip(label, e.currentTarget)} onMouseLeave={hideTip} onFocus={e => showTip(label, e.currentTarget)} onBlur={hideTip}
                className={`nav-item ${active ? 'active' : ''} ${rail ? '!h-[46px] !justify-center !px-0' : ''}`}>
                {active && <motion.span layoutId="nav-active" className="nav-pill" transition={reduce ? { duration: 0 } : motionTokens.spring.morph} />}
                <Icon size={rail ? 21 : 18} className="shrink-0" />
                {!rail && <span className="min-w-0 truncate">{label}</span>}
                {badge > 0 && !rail && <span className="ml-auto rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-700">{badge}</span>}
                {badge > 0 && rail && <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[9px] font-bold leading-none text-white">{badge > 99 ? '99+' : badge}</span>}
              </button>;
            })}</div>
          </div>)}
        </nav>

        {!rail && <div className="mx-4 mb-3 shrink-0 rounded-xl border border-teal-100 bg-[#f4fafb] p-3.5 [@media(max-height:900px)]:hidden"><div className="mb-2 flex items-center gap-2 text-teal-700"><ShieldCheck size={17} /><p className="text-xs font-bold">Maklumat terlindung</p></div><p className="text-[11px] leading-relaxed text-slate-400">Data anak yatim hanya boleh diakses oleh pihak yang dibenarkan.</p></div>}

        <div className={`shrink-0 border-t border-slate-200/80 ${rail ? 'flex flex-col items-center gap-2 px-3 py-3' : 'p-4'}`}>
          {rail
            ? <>
              <div className="grid h-10 w-10 place-items-center rounded-full bg-teal-100 text-xs font-bold text-teal-700" title={name} onMouseEnter={e => showTip(name, e.currentTarget)} onMouseLeave={hideTip}>{role === 'admin' ? 'AD' : 'AF'}</div>
              {onLogout && <button title="Log keluar" aria-label="Log keluar" onClick={onLogout} onMouseEnter={e => showTip('Log keluar', e.currentTarget)} onMouseLeave={hideTip} className="grid h-10 w-10 place-items-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-teal-700"><LogOut size={18} /></button>}
            </>
            : <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-full bg-teal-100 text-xs font-bold text-teal-700">{role === 'admin' ? 'AD' : 'AF'}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-800">{name}</p><p className="text-[11px] capitalize text-slate-400">{role === 'admin' ? 'Pentadbir' : 'Penaja'}</p></div>{onLogout && <button title="Log keluar" aria-label="Log keluar" onClick={onLogout} className="text-slate-400 hover:text-teal-600"><LogOut size={16} /></button>}</div>}
        </div>
      </aside>

      {onToggle && <button onClick={() => { hideTip(); onToggle(); }} aria-label={collapsed ? 'Besarkan menu' : 'Kecilkan menu'} aria-expanded={!collapsed} title={collapsed ? 'Besarkan menu' : 'Kecilkan menu'}
        className="absolute -right-3.5 top-[104px] z-10 hidden h-9 w-7 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-[0_4px_14px_-4px_rgba(15,23,42,.25)] transition hover:text-teal-700 md:grid">
        {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
      </button>}
    </div>

    {rail && tip && <div role="tooltip" className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 shadow-lg" style={{ top: tip.top, left: tip.left }}>{tip.label}</div>}
  </>;
}
