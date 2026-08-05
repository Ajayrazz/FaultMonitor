import { useEffect, useRef, useState, useCallback } from 'react';

export type PollingStatus = 'connected' | 'reconnecting' | 'error';

export function useAdaptivePolling(
  callback: () => Promise<void>,
  intervalMs: number = 3000
) {
  const [status, setStatus] = useState<PollingStatus>('connected');
  const savedCallback = useRef(callback);
  const triggerRef = useRef<(() => void) | null>(null);

  // Keep callback fresh
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  useEffect(() => {
    let timeoutId: number | null = null;
    let isMounted = true;
    let currentBackoff = intervalMs;
    let fetching = false;

    const poll = async () => {
      if (!isMounted) return;
      
      // Clear any pending timeouts if we were triggered manually
      if (timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (document.visibilityState === 'visible' && !fetching) {
        fetching = true;
        try {
          await savedCallback.current();
          if (isMounted) {
            setStatus('connected');
            currentBackoff = intervalMs; // Reset to normal interval on success
          }
        } catch {
          if (isMounted) {
            setStatus('reconnecting');
            // Exponential backoff, max out at 30 seconds
            currentBackoff = Math.min(currentBackoff * 1.5, 30000);
          }
        } finally {
          fetching = false;
        }
      }

      if (isMounted) {
        timeoutId = window.setTimeout(() => poll(), currentBackoff);
      }
    };

    triggerRef.current = () => {
      if (!fetching) poll();
    };

    poll();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !fetching) {
        poll();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isMounted = false;
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [intervalMs]);

  const forceFetch = useCallback(() => {
    if (triggerRef.current) triggerRef.current();
  }, []);

  return { status, forceFetch };
}
