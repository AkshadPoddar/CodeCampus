import { useCallback, useEffect, useState } from 'react';
import { phase6Actions, phase6Urls, readPhase6 } from '../services/phase6Service.js';

// The generation POST follows the read, so Strict Mode's cancelled first effect cannot issue a plan.
export async function loadOrIssueToday(signal, read = readPhase6, generate = phase6Actions.generate) {
  const data = await read(phase6Urls.today, signal);
  if (signal.aborted || data.plan !== null) return data;
  return generate(signal);
}

export function useTodayPlan() {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    void loadOrIssueToday(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ attempt, data }); },
      (error) => { if (!controller.signal.aborted) setResult({ attempt, error }); },
    );
    return () => controller.abort();
  }, [attempt]);
  const current = result?.attempt === attempt ? result : null;
  return { data: current?.data, error: current?.error, retry, accept: (data) => setResult({ attempt, data }) };
}
