import { useEffect, useState } from 'react';
import { executionPending } from '../services/judgeService.js';
import { pollExecution } from '../services/executionPolling.js';
import { readProblemData } from '../services/problemService.js';

export function useExecutionPolling(url, initial) {
  const [view, setView] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const pending = executionPending(initial);
  useEffect(() => {
    if (!url) return undefined;
    return pollExecution((signal) => readProblemData(url, signal), (update) => {
      setView((current) => ({ ...(current?.url === url ? current : {}), url, ...update }));
    }, { pending });
  }, [url, attempt, pending]);

  const current = view?.url === url ? view : {};
  return {
    job: current.data ?? initial, error: current.error, paused: current.paused,
    retry: () => {
      setView((previous) => ({ ...previous, paused: false, error: null }));
      setAttempt((value) => value + 1);
    },
  };
}
