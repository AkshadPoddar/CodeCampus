import { executionPending } from './judgeService.js';

const pollDelayMs = 1600;
// The queue and worker lease can each last up to five minutes.
export const pollLimitMs = 660000;
const shouldRetry = (error) => !error.response || error.response.status >= 500 || error.response.status === 429;

export function pollExecution(load, notify, { pending = false, clock = globalThis, now = Date.now } = {}) {
  const controller = new AbortController();
  const expires = now() + pollLimitMs;
  let timer;
  let delay = pollDelayMs;
  const schedule = (ms) => { timer = clock.setTimeout(poll, Math.min(ms, Math.max(0, expires - now()))); };

  function expire() {
    controller.abort();
    notify({ paused: true, error: null });
  }

  async function poll() {
    if (controller.signal.aborted) return;
    if (now() >= expires) {
      expire();
      return;
    }
    timer = clock.setTimeout(expire, expires - now());
    try {
      const data = await load(controller.signal);
      if (controller.signal.aborted) return;
      clock.clearTimeout(timer);
      notify({ data, error: null, paused: false });
      delay = pollDelayMs;
      if (executionPending(data)) schedule(delay);
    } catch (error) {
      if (controller.signal.aborted) return;
      clock.clearTimeout(timer);
      const retrying = shouldRetry(error);
      notify({ error, paused: !retrying });
      if (retrying) {
        delay = Math.min(delay * 2, 10000);
        schedule(delay);
      }
    }
  }
  schedule(pending ? pollDelayMs : 0);
  return () => {
    controller.abort();
    clock.clearTimeout(timer);
  };
}
