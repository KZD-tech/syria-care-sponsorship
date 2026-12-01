export const PAGE_SIZES = [25, 50, 100, 'all'];

/** "Papar: 25 / 50 / 100 / Semua" for long lists. The value is a number or 'all'. */
export default function PageSizeSelect({ value, onChange, total, sizes = PAGE_SIZES, label = 'Bilangan rekod sehalaman' }) {
  return <label className="flex items-center gap-2 text-[11px] font-medium text-slate-500">Papar
    <select aria-label={label} value={String(value)} onChange={e => onChange(e.target.value === 'all' ? 'all' : Number(e.target.value))} className="input !w-auto !py-1.5 text-xs">
      {sizes.map(size => <option key={size} value={String(size)}>{size === 'all' ? `Semua${total != null ? ` (${total})` : ''}` : size}</option>)}
    </select>
  </label>;
}
