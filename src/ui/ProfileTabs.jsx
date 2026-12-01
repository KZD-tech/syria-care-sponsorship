/** Tabs for a long page. `tabs`: [{ id, label, badge? }]; sticks under the top bar so it stays in reach while scrolling. */
export default function ProfileTabs({ tabs, value, onChange, label = 'Bahagian profil' }) {
  return <div role="tablist" aria-label={label} className="sticky top-[68px] z-10 -mx-1 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white/95 px-1 backdrop-blur">
    {tabs.map(tab => <button key={tab.id} type="button" role="tab" aria-selected={value === tab.id} onClick={() => onChange(tab.id)}
      className={`relative flex shrink-0 items-center gap-2 whitespace-nowrap px-4 py-3 text-sm font-semibold transition-colors ${value === tab.id ? 'text-[#135d6f]' : 'text-slate-500 hover:text-slate-700'}`}>
      {tab.label}
      {tab.badge ? <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[10px] font-bold ${tab.alert ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-600'}`}>{tab.badge}</span> : null}
      {value === tab.id && <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-[#135d6f]" />}
    </button>)}
  </div>;
}
