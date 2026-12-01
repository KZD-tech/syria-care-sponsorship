import { useCallback, useEffect, useRef, useState } from 'react';

function read(key, fallback) {
  try { const raw = globalThis.sessionStorage?.getItem(key); return raw == null ? fallback : JSON.parse(raw); } catch { return fallback; }
}
function write(key, value) {
  try { globalThis.sessionStorage?.setItem(key, JSON.stringify(value)); } catch { /* private window or storage blocked: the page still works, it just forgets */ }
}

/**
 * useState that survives leaving the page and coming back (for example Senarai Penaja -> a profile -> Kembali),
 * for the rest of the browser session. Falls back to a normal state when storage is not available.
 */
export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => read(key, initial));
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } write(key, value); }, [key, value]);
  const set = useCallback(next => setValue(next), []);
  return [value, set];
}

/** Forget what a list remembered, e.g. on "Set semula penapis". */
export function clearPersisted(...keys) {
  keys.forEach(key => { try { globalThis.sessionStorage?.removeItem(key); } catch { /* ignore */ } });
}
