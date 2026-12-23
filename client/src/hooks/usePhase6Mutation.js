import { useEffect, useRef, useState } from 'react';

export function usePhase6Mutation() {
  const request = useRef(null);
  const [state, setState] = useState({ pending: false, error: null });
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, []);

  async function submit(operation, onSuccess = () => {}) {
    // A synchronous guard also blocks two clicks before React re-renders.
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setState({ pending: true, error: null });
    try {
      const data = await operation(controller.signal);
      if (!controller.signal.aborted) onSuccess(data);
    } catch (error) {
      if (!controller.signal.aborted) setState({ pending: false, error });
    } finally {
      if (request.current === controller) {
        request.current = null;
        if (!controller.signal.aborted) setState((previous) => ({ ...previous, pending: false }));
      }
    }
  }
  return { ...state, submit, clearError: () => setState((previous) => ({ ...previous, error: null })) };
}
