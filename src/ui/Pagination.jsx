// Ported from Arc "pagination" (MIT, (c) 2026 Elia Kuratli) - see src/ui/LICENSES.md.
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { motionTokens } from './motionTokens';
import styles from './Pagination.module.css';

const slot = 1000 / 9;
const slide = {
  enter: shift => ({ opacity: 0, x: `${slot * shift}%` }),
  center: { opacity: 1, x: '0%' },
  exit: shift => ({ opacity: 0, x: `${-slot * shift}%`, transition: { x: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.instant, ease: motionTokens.ease.standard } } }),
};

/** Five-page window; the numbers travel like a belt and one mark glides to the current page. */
export default function Pagination({ page, pageCount, onPageChange, label = 'Halaman' }) {
  const reduced = useReducedMotion() ?? false;
  const navRef = useRef(null);
  const markX = useMotionValue(0);
  const markY = useMotionValue(0);
  const safePageCount = Math.max(0, Math.floor(pageCount));
  const currentPage = safePageCount > 0 ? Math.min(Math.max(1, Math.floor(page)), safePageCount) : 0;
  const start = safePageCount > 0 ? Math.max(1, Math.min(safePageCount - 4, currentPage - 2)) : 1;
  const [previousStart, setPreviousStart] = useState(start);
  const [shift, setShift] = useState(0);
  if (previousStart !== start) { setShift(start - previousStart); setPreviousStart(start); }
  const visible = Array.from({ length: Math.min(safePageCount, 5) }, (_, index) => start + index);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const current = nav?.querySelector("[aria-current='page']");
    if (!nav || !current) return undefined;
    const place = instant => {
      const x = current.offsetLeft, y = current.offsetTop;
      if (instant || reduced) { markX.jump(x); markY.jump(y); return; }
      animate(markX, x, motionTokens.spring.morph);
      animate(markY, y, motionTokens.spring.morph);
    };
    place(!('markReady' in nav.dataset));
    nav.dataset.markReady = '';
    if (typeof ResizeObserver === 'undefined') return undefined;
    let size = `${nav.offsetWidth}x${nav.offsetHeight}`;
    const observer = new ResizeObserver(() => { const next = `${nav.offsetWidth}x${nav.offsetHeight}`; if (next !== size) { size = next; place(true); } });
    observer.observe(nav);
    return () => observer.disconnect();
  }, [currentPage, start, safePageCount, reduced, markX, markY]);

  if (safePageCount <= 1) return null;
  return <nav ref={navRef} className={styles.nav} aria-label={label}>
    <button type="button" className={styles.step} onClick={() => onPageChange(currentPage - 1)} disabled={currentPage <= 1} aria-label="Halaman sebelumnya"><ChevronLeft size={16} aria-hidden="true" /></button>
    <motion.span aria-hidden="true" className={styles.mark} style={{ x: markX, y: markY }} />
    <AnimatePresence mode="popLayout" initial={false} custom={shift}>
      {visible.map(number => <motion.button type="button" key={number} onClick={() => onPageChange(number)} aria-label={`Halaman ${number}`} aria-current={currentPage === number ? 'page' : undefined}
        layout={reduced ? false : 'position'} layoutDependency={start} custom={shift} variants={slide} initial={reduced ? false : 'enter'} animate="center" exit={reduced ? undefined : 'exit'}
        transition={reduced ? { duration: 0 } : { x: motionTokens.spring.smooth, layout: motionTokens.spring.smooth, opacity: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter } }}>{number}</motion.button>)}
    </AnimatePresence>
    <button type="button" className={styles.step} onClick={() => onPageChange(currentPage + 1)} disabled={currentPage >= safePageCount} aria-label="Halaman seterusnya"><ChevronRight size={16} aria-hidden="true" /></button>
  </nav>;
}
