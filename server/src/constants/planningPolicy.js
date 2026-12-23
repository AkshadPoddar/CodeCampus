export const planningPolicy = Object.freeze({
  version: 1, timezone: 'Asia/Kolkata', availableMinutes: 60, newProblems: 2, revisions: 3,
  maxItems: 25, maxDisplaced: 75, maxRefreshes: 3, refreshCooldownMs: 60_000,
  recommendationLimit: 20, revisionCandidateLimit: 100, historyLookback: 7,
  readsPerMinute: 30, writesPerMinute: 10, estimates: Object.freeze({ easy: 15, medium: 30, hard: 45, revision: 10 }),
});

export function defaultPreferences() {
  return { availableMinutes: planningPolicy.availableMinutes, newProblems: planningPolicy.newProblems,
    revisions: planningPolicy.revisions, preferredDifficulty: null, preferredTopics: [], placementInterests: [],
    timezone: planningPolicy.timezone, version: 0 };
}
