// Toast stack modelled on beUI "animated-toast-stack" (MIT, (c) 2026 Saurabh Chauhan) - see src/ui/LICENSES.md.
// Spring-stacked cards with status icons; newest on top; respects reduced motion.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, Check, Info, X } from 'lucide-react';

const STACK_SPRING = { type: 'spring', stiffness: 420, damping: 34, mass: 0.75 };
const ICON = { success: Check, error: AlertCircle, info: Info };
const TONE = { success: 'bg-emerald-400/15 text-emerald-300', error: 'bg-rose-400/15 text-rose-300', info: 'bg-sky-400/15 text-sky-300' };

function toastStatus(text) {
  return /gagal|ralat|tidak dapat|tidak sah/i.test(text) ? 'error' : /berjaya|disimpan|dieksport|dikemas kini|ditambah/i.test(text) ? 'success' : 'info';
}

export default function ToastStack({ toasts, onDismiss }) {
  const reduce = useReducedMotion();
  const visible = toasts.slice(-3);
  return <div className="pointer-events-none fixed bottom-5 right-5 z-[60] flex w-[min(360px,calc(100vw-2.5rem))] flex-col items-end" aria-live="polite" aria-atomic="false">
    <AnimatePresence initial={false}>
      {visible.map((toast, index) => {
        const depth = visible.length - 1 - index;
        const status = toast.status || toastStatus(toast.text);
        const Icon = ICON[status];
        return <motion.div key={toast.id} layout={!reduce} role="status"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: depth > 1 ? 0.75 : 1, y: 0, scale: reduce ? 1 : 1 - depth * 0.03 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96, transition: { duration: 0.16 } }}
          transition={reduce ? { duration: 0.12 } : STACK_SPRING}
          className="pointer-events-auto mt-2 flex w-full items-start gap-3 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-xl">
          <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${TONE[status]}`}><Icon size={14} /></span>
          <p className="min-w-0 flex-1 leading-snug">{toast.text}</p>
          <button onClick={() => onDismiss(toast.id)} aria-label="Tutup notifikasi" className="-mr-1 rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"><X size={14} /></button>
        </motion.div>;
      })}
    </AnimatePresence>
  </div>;
}
