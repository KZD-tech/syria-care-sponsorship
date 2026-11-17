// Ported from Arc "segmented-control" (MIT, (c) 2026 Elia Kuratli) - see src/ui/LICENSES.md.
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { motionTokens } from './motionTokens';
import styles from './SegmentedControl.module.css';

/** options: [{ value, label, count? }]. Only the highlight travels; arrow keys, Home and End move the selection. */
export default function SegmentedControl({ options, value, onValueChange, label, className = '' }) {
  const id = useId();
  const reduced = useReducedMotion();
  const track = useRef(null);

  useLayoutEffect(() => {
    const node = track.current;
    if (!node) return undefined;
    const edges = () => {
      const rest = node.scrollWidth - node.clientWidth - node.scrollLeft;
      node.toggleAttribute('data-fade-start', node.scrollLeft > 1);
      node.toggleAttribute('data-fade-end', rest > 1);
    };
    edges();
    node.addEventListener('scroll', edges, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(edges);
    observer?.observe(node);
    return () => { node.removeEventListener('scroll', edges); observer?.disconnect(); };
  }, [options.length]);

  const first = useRef(true);
  useEffect(() => {
    const node = track.current;
    const button = node?.querySelector('[aria-pressed="true"]');
    if (!node || !button || node.scrollWidth <= node.clientWidth) { first.current = false; return; }
    const room = 20, start = button.offsetLeft - room, end = button.offsetLeft + button.offsetWidth + room - node.clientWidth;
    const left = node.scrollLeft > start ? start : node.scrollLeft < end ? end : node.scrollLeft;
    if (left !== node.scrollLeft) node.scrollTo({ left: Math.max(0, left), behavior: first.current || reduced ? 'auto' : 'smooth' });
    first.current = false;
  }, [value, reduced]);

  const selectedIndex = Math.max(0, options.findIndex(option => option.value === value));
  const onKeyDown = event => {
    const last = options.length - 1;
    const target = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? (selectedIndex === last ? 0 : selectedIndex + 1)
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? (selectedIndex === 0 ? last : selectedIndex - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (target < 0 || !options[target]) return;
    event.preventDefault();
    onValueChange(options[target].value);
    track.current?.querySelector(`[data-value="${CSS.escape(options[target].value)}"]`)?.focus({ preventScroll: true });
  };

  return <div className={`${styles.root} ${className}`} role="group" aria-label={label}>
    <LayoutGroup id={id}><motion.div ref={track} layoutScroll className={styles.track}>
      {options.map((option, index) => <button key={option.value} className={styles.button} type="button" data-value={option.value} aria-pressed={value === option.value} tabIndex={index === selectedIndex ? 0 : -1} onClick={() => onValueChange(option.value)} onKeyDown={onKeyDown}>
        {value === option.value && <motion.span className={styles.selection} layoutId="selection" layoutDependency={value} transition={reduced ? { duration: 0 } : motionTokens.spring.morph} aria-hidden="true" />}
        <span className={styles.label}>{option.label}{option.count != null && <span className={styles.count}>{option.count}</span>}</span>
      </button>)}
    </motion.div></LayoutGroup>
  </div>;
}
