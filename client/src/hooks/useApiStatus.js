import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchHealth } from '../services/api.js';

export function useApiStatus() {
  const [status, setStatus] = useState('checking');
  const [retryVersion, setRetryVersion] = useState(0);
  const requestRef = useRef(null);

  useEffect(() => {
    let active = true;
    let timer;

    async function check() {
      const controller = new AbortController();
      requestRef.current = controller;
      try {
        await fetchHealth(controller.signal);
        if (active) setStatus('online');
      } catch {
        if (active && !controller.signal.aborted) setStatus('offline');
      } finally {
        if (active) timer = window.setTimeout(check, 30000);
      }
    }

    void check();
    return () => {
      active = false;
      window.clearTimeout(timer);
      requestRef.current?.abort();
    };
  }, [retryVersion]);

  const retry = useCallback(() => {
    setStatus('checking');
    setRetryVersion((version) => version + 1);
  }, []);

  return { status, retry };
}
