import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { protectedApi } from '../services/api.js';
import { clockAnchor, remainingAt } from '../utils/phase7.js';
import { phase6Error } from '../utils/phase6.js';
import { useRetryDeadline } from './useRetryDeadline.js';

export async function phase7Read(url, signal) {
  const response = await protectedApi.get(url, { signal });
  return response.data.data;
}

export function usePhase7Resource(url, { interval = url?.startsWith('/problems') ? 0 : 15000, reconcile = interval > 0, retain = false } = {}) {
  const [result, setResult] = useState(null);
  const [request, setRequest] = useState(0);
  const [background, setBackground] = useState(null);
  const scope = useMemo(() => ({ url }), [url]);
  const retry = useCallback(() => setRequest((value) => value + 1), []);
  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();
    let busy = false;
    let denied = false;
    async function load() {
      if (busy || denied || controller.signal.aborted) return;
      busy = true;
      const started = performance.now();
      try {
        const data = await phase7Read(url, controller.signal);
        if (!controller.signal.aborted) setResult({ scope, request, data, started, received: performance.now() });
      } catch (error) {
        if (!controller.signal.aborted) {
          denied = [401, 403, 404].includes(error.response?.status);
          if (denied) stopRevalidation();
          setResult({ scope, request, error });
        }
      } finally {
        busy = false;
        if (!controller.signal.aborted) setBackground(null);
      }
    }
    const visibleLoad = () => {
      if (document.visibilityState === 'visible' && !busy && !denied && !controller.signal.aborted) {
        setBackground({ scope, request });
        void load();
      }
    };
    void load();
    const timer = interval ? setInterval(visibleLoad, interval) : null;
    if (reconcile) {
      document.addEventListener('visibilitychange', visibleLoad);
      window.addEventListener('online', visibleLoad);
      window.addEventListener('focus', visibleLoad);
    }
    function stopRevalidation() {
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', visibleLoad);
      window.removeEventListener('online', visibleLoad);
      window.removeEventListener('focus', visibleLoad);
    }
    return () => {
      controller.abort();
      stopRevalidation();
    };
  }, [url, scope, request, interval, reconcile]);
  const fresh = result?.scope === scope && result.request === request;
  const current = fresh || (retain && result?.scope === scope && result.data) ? result : null;
  return { ...current, retry, loading: Boolean(url && (!fresh || (background?.scope === scope && background.request === request))) };
}

export function usePhase7Mutation() {
  const active = useRef(null);
  const [state, setState] = useState({ pending: false, error: null });
  const waiting = useRetryDeadline(state.error ? phase6Error(state.error).retryAt : null);
  useEffect(() => () => active.current?.abort(), []);
  async function submit(method, url, body, success, key) {
    if (active.current || waiting) return;
    const controller = new AbortController();
    active.current = controller;
    setState({ pending: true, error: null });
    try {
      const response = await protectedApi.request({ method, url, data: body, signal: controller.signal,
        ...(key && { headers: { 'Idempotency-Key': key } }), timeout: 15000 });
      if (!controller.signal.aborted) success(response.data.data);
    } catch (error) {
      if (!controller.signal.aborted) setState({ pending: false, error });
    } finally {
      if (!controller.signal.aborted) {
        active.current = null;
        setState((previous) => ({ ...previous, pending: false }));
      }
    }
  }
  return { ...state, waiting, submit };
}

export function useDeadline(resource, deadlineAt) {
  const [now, setNow] = useState(() => performance.now());
  const serverTime = resource.data?.serverTime;
  const { started, received } = resource;
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const anchor = deadlineAt && serverTime ? clockAnchor(deadlineAt, serverTime, started, received) : null;
  return remainingAt(anchor, Math.max(now, received ?? 0));
}
