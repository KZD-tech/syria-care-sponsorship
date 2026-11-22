import { useCallback, useEffect, useState } from 'react';

// Collapsed/expanded preference for the side panel. Per-viewer convenience only: storage can be blocked, so it is always optional.
const KEY = 'sc.sidebar.collapsed';
export const SIDEBAR_WIDTH = { expanded: 248, collapsed: 76 };

export function readCollapsed() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function useSidebarCollapsed() {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = useCallback(() => setCollapsed(current => {
    const next = !current;
    try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
    return next;
  }), []);
  return [collapsed, toggle];
}

/** True from the md breakpoint up (where the panel can collapse to an icon rail); the mobile drawer is always full width. */
export function useIsDesktop() {
  const query = '(min-width: 768px)';
  const [desktop, setDesktop] = useState(() => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : true));
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const media = window.matchMedia(query);
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return desktop;
}
