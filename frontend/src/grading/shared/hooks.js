import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Load data and optionally keep it fresh. Data stays on screen during
 * polling refreshes (no flicker) but is cleared when deps change, so a
 * different record never shows stale content. Polling pauses while the tab
 * is hidden.
 *
 *   const { data, error, loading, refresh } = useLoader(() => fetchX(id), [id], { pollMs: 5000 });
 */
export function useLoader(fetcher, deps, { pollMs = 0, enabled = true } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: enabled });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const data = await fetcherRef.current();
      if (id === requestId.current) setState({ data, error: null, loading: false });
    } catch (error) {
      if (id === requestId.current) setState((s) => ({ ...s, error, loading: false }));
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    setState({ data: null, error: null, loading: true });
    refresh();
    // Stale responses from the previous deps are ignored via requestId.
    return () => { requestId.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, enabled]);

  useEffect(() => {
    if (!pollMs || !enabled) return undefined;
    const tick = () => { if (document.visibilityState === 'visible') refresh(); };
    const timer = setInterval(tick, pollMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [pollMs, enabled, refresh]);

  return { ...state, refresh };
}

const ROUTE_PREFIX = '#/grading';

function readRoute() {
  const { hash } = window.location;
  if (!hash.startsWith(ROUTE_PREFIX)) return [];
  return hash.slice(ROUTE_PREFIX.length).split('/').filter(Boolean);
}

/** Minimal hash router: "#/grading/review/12/40" → ['review', '12', '40']. */
export function useHashRoute() {
  const [segments, setSegments] = useState(readRoute);

  useEffect(() => {
    const onChange = () => setSegments(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const navigate = useCallback((path = '') => {
    const next = `${ROUTE_PREFIX}/${path}`.replace(/\/+$/, '');
    if (window.location.hash !== next) window.location.hash = next;
  }, []);

  return [segments, navigate];
}

export function isGradingRoute() {
  return window.location.hash.startsWith(ROUTE_PREFIX);
}
