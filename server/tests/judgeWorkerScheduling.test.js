import { afterEach, describe, expect, it, vi } from 'vitest';
import { claimExecution, stopExecution } from '../src/services/judge/queue.js';
import { startJudgeWorker } from '../src/workers/judge.worker.js';

vi.mock('../src/services/judge/queue.js', () => ({
  beginCase: vi.fn(), claimExecution: vi.fn(), observeProviderUsage: vi.fn(),
  recordCase: vi.fn(), stopExecution: vi.fn(),
}));

describe('judge worker scheduling', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it('keeps the original idle poll deadline after an empty settlement-triggered claim', async () => {
    vi.useFakeTimers();
    const claims = [];
    const start = performance.now();
    let queued = { _id: 'first', totalCases: 0 };
    vi.mocked(claimExecution).mockImplementation(async () => {
      claims.push(performance.now() - start);
      const job = queued;
      queued = null;
      return job;
    });
    vi.mocked(stopExecution).mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(true), 100)));
    const stop = startJudgeWorker({ provider: 'mock', worker: true, concurrent: 1, pollMs: 1500 }, {
      databaseReady: () => true, provider: {}, logger: { error: vi.fn(), warn: vi.fn() },
    });
    try {
      await vi.advanceTimersByTimeAsync(101);
      expect(claims).toEqual([0, 101]);
      queued = { _id: 'later', totalCases: 0 };
      await vi.advanceTimersByTimeAsync(1399);
      expect(claims).toEqual([0, 101, 1500]);
      expect(stopExecution).toHaveBeenCalledTimes(2);
    } finally {
      const stopped = stop();
      await vi.advanceTimersByTimeAsync(100);
      await stopped;
    }
  });
});
