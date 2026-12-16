import { useCallback, useEffect, useRef, useState } from 'react';
import { readProblemData, writeProblemData } from '../services/problemService.js';

export function useProblemResource(url) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();
    void readProblemData(url, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ url, attempt, data }); },
      (error) => { if (!controller.signal.aborted) setResult({ url, attempt, error }); },
    );
    return () => controller.abort();
  }, [url, attempt]);

  const current = result?.url === url && result.attempt === attempt ? result : null;
  return { data: current?.data, error: current?.error, retry };
}

export function useProblemMutation() {
  const controller = useRef(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function submit(method, url, body, onSuccess) {
    if (controller.current) return;
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError(null);
    try {
      const data = await writeProblemData(method, url, body, request.signal);
      if (!request.signal.aborted) onSuccess(data);
    } catch (failure) {
      if (!request.signal.aborted) setError(failure);
    } finally {
      if (!request.signal.aborted) {
        controller.current = null;
        setPending(false);
      }
    }
  }
  return { pending, error, submit };
}
