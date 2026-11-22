// Pulse treatment from Arc "skeleton" (MIT, (c) 2026 Elia Kuratli) - see src/ui/LICENSES.md.
// Each block dims a beat after the previous one so the wait reads as one calm wave, then rests (finite pulse).
import styles from './Skeleton.module.css';
import { readCollapsed, SIDEBAR_WIDTH } from '../sidebarState';

export function SkeletonBlock({ className = '', index = 0, style }) {
  return <span aria-hidden="true" className={`${styles.block} ${className}`} style={{ '--index': index, ...style }} />;
}

/** Placeholder of the signed-in workspace: sidebar, header, KPI tiles and table rows. */
export function WorkspaceSkeleton({ label = 'Memuatkan data' }) {
  const width = readCollapsed() ? SIDEBAR_WIDTH.collapsed : SIDEBAR_WIDTH.expanded;
  return <div role="status" aria-busy="true" aria-label={label} className="min-h-screen bg-white">
    <aside className="fixed bottom-3 left-3 top-3 hidden flex-col gap-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 md:flex" style={{ width }}>
      {width === SIDEBAR_WIDTH.collapsed ? <SkeletonBlock className="mb-4 h-11 w-full" /> : <img src="/syria-care-logo.png" alt="Syria Care" className="mb-4 h-auto w-[160px] opacity-80" />}
      {Array.from({ length: 8 }, (_, i) => <SkeletonBlock key={i} index={i} className="h-9 w-full shrink-0" />)}
    </aside>
    <div className="md:pl-[var(--sk-pad)]" style={{ '--sk-pad': `${width + 24}px` }}>
      <div className="flex h-16 items-center justify-between border-b border-slate-100 px-5 sm:px-8"><SkeletonBlock className="h-5 w-40" /><SkeletonBlock index={1} className="h-8 w-28" /></div>
      <main className="space-y-5 p-5 sm:p-8">
        <div><SkeletonBlock className="h-3 w-28" /><SkeletonBlock index={1} className="mt-3 h-7 w-64" /></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="card p-5"><SkeletonBlock index={i} className="h-3 w-24" /><SkeletonBlock index={i + 1} className="mt-4 h-8 w-20" /><SkeletonBlock index={i + 2} className="mt-3 h-3 w-32" /></div>)}</div>
        <div className="card p-5 space-y-4">{Array.from({ length: 7 }, (_, i) => <div key={i} className="flex items-center gap-4"><SkeletonBlock index={i} className="h-9 w-9 !rounded-full" /><SkeletonBlock index={i} className="h-4 flex-1" /><SkeletonBlock index={i + 1} className="hidden h-4 w-24 sm:block" /><SkeletonBlock index={i + 2} className="h-6 w-20" /></div>)}</div>
      </main>
    </div>
    <span className="sr-only">{label}...</span>
  </div>;
}
