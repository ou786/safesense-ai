import { useEffect, useRef, useState } from 'react';

import { getErrorMessage } from '../api';

export interface PollingResult<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  lastUpdated: Date | null;
  refresh: () => void;
}

/**
 * Fetch once, then refresh on an interval. Keeps the previous payload while a
 * refresh is in flight so the dashboard does not flash empty every 5 seconds.
 */
export function usePolling<T>(
  fetcher: () => Promise<T>,
  intervalMs = 5_000,
  refreshKey = '',
): PollingResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let active = true;

    const run = async () => {
      try {
        const result = await fetcherRef.current();
        if (!active) return;
        setData(result);
        setError(null);
        setLastUpdated(new Date());
      } catch (err) {
        if (!active) return;
        setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };

    void run();
    const timer = setInterval(run, intervalMs);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [intervalMs, refreshKey, tick]);

  return {
    data,
    error,
    loading,
    lastUpdated,
    refresh: () => setTick((value) => value + 1),
  };
}
