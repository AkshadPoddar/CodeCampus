import { planningPolicy as policy } from '../../constants/planningPolicy.js';

const categories = [
  { target: 'revisions', actual: 'revisionsCompleted', maximum: 15, minutes: 10, label: 'revision' },
  { target: 'newProblems', actual: 'newProblemsCompleted', maximum: 10, minutes: 15, label: 'new-practice' },
];
const minimumWorkload = (targets) => targets.revisions * policy.estimates.revision
  + targets.newProblems * (policy.estimates[targets.preferredDifficulty] ?? policy.estimates.easy);
export function adaptiveSuggestion(preferences, priorGoals, dueRevisionCount, protectNewPractice = false) {
  const history = priorGoals.slice(0, policy.historyLookback).filter((goal) => goal.newProblemsCompleted + goal.revisionsCompleted > 0);
  if (preferences.revisions > 0 && dueRevisionCount >= preferences.revisions * 2 && preferences.revisions < 15) {
    const proposed = { revisions: preferences.revisions + 1 };
    if (minimumWorkload({ ...preferences, ...proposed }) > preferences.availableMinutes && preferences.newProblems > (protectNewPractice ? 1 : 0)) {
      proposed.newProblems = preferences.newProblems - 1;
    }
    if (minimumWorkload({ ...preferences, ...proposed }) <= preferences.availableMinutes) return {
      reason: `${dueRevisionCount} available revisions are due, at least twice your daily revision target.`, proposedChanges: proposed,
    };
  }
  for (const category of categories) {
    const { target, actual, label } = category;
    const applicable = history.filter((goal) => goal.targets[target] > 0);
    const low = applicable.filter((goal) => goal[actual] < goal.targets[target] / 2).length;
    if (applicable.length >= 5 && low >= 4 && preferences[target] > 0
      && preferences.newProblems + preferences.revisions > 1 && !(target === 'newProblems' && protectNewPractice && preferences.newProblems === 1)) {
      return { reason: `On ${low} prior active days, you completed less than half your ${label} target.`, proposedChanges: { [target]: preferences[target] - 1 } };
    }
  }
  for (const { target, actual, label, maximum } of categories) {
    const applicable = history.filter((goal) => goal.targets[target] > 0);
    const full = applicable.filter((goal) => goal[actual] >= goal.targets[target]).length;
    if (full >= 5 && preferences[target] < maximum && minimumWorkload({ ...preferences, [target]: preferences[target] + 1 }) <= preferences.availableMinutes) {
      return { reason: `You met your ${label} target on ${full} prior active days. Your estimated time budget can support one more.`, proposedChanges: { [target]: preferences[target] + 1 } };
    }
  }
  return null;
}
