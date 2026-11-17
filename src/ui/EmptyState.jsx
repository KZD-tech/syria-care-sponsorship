// Adapted from Arc "empty-state" (MIT, (c) 2026 Elia Kuratli) - see src/ui/LICENSES.md.
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Inbox } from 'lucide-react';
import { motionTokens } from './motionTokens';
import styles from './EmptyState.module.css';

const textIn = { opacity: 0, y: '0.3em', filter: `blur(${motionTokens.blur.soft}px)` };
const shown = { opacity: 1, y: '0em', filter: 'blur(0px)' };
const textOut = { opacity: 0, y: '-0.3em', filter: `blur(${motionTokens.blur.subtle}px)`, transition: { duration: motionTokens.duration.fast, ease: motionTokens.ease.standard } };

/** Icon settles in once; when the copy changes (e.g. a new filter) it crossfades in place. */
export default function EmptyState({ title, description, action, icon, className = '' }) {
  const reduce = useReducedMotion();
  const swap = reduce
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: motionTokens.duration.instant } }
    : { initial: textIn, animate: shown, exit: textOut, transition: { duration: motionTokens.duration.standard, ease: motionTokens.ease.enter } };
  return <section className={`${styles.root} ${className}`} aria-live="polite">
    <div className={styles.icon} aria-hidden="true">{icon ?? <Inbox size={22} strokeWidth={1.6} />}</div>
    <h3><AnimatePresence mode="popLayout" initial={false}><motion.span key={title} className={styles.line} {...swap}>{title}</motion.span></AnimatePresence></h3>
    <p><AnimatePresence mode="popLayout" initial={false}><motion.span key={description} className={styles.line} {...swap}>{description}</motion.span></AnimatePresence></p>
    {action && <div className={styles.action}>{action}</div>}
  </section>;
}
