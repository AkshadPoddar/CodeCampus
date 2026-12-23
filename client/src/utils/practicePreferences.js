import { difficulties } from './problems.js';

export function preferenceValues(preferences) {
  return { availableMinutes: String(preferences.availableMinutes), newProblems: String(preferences.newProblems), revisions: String(preferences.revisions),
    preferredDifficulty: preferences.preferredDifficulty ?? '', preferredTopics: [...preferences.preferredTopics],
    placementInterests: [...preferences.placementInterests], timezone: preferences.pendingTimezone ?? preferences.timezone };
}
export function validTimezone(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100 || /^[+-]/.test(value)) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}
export function preferencePatch(values, preferences) {
  const errors = {};
  const fields = ['availableMinutes', 'newProblems', 'revisions'];
  const bounds = [[15, 240], [0, 10], [0, 15]];
  const normalized = { ...values, preferredDifficulty: values.preferredDifficulty || null, timezone: values.timezone.trim() };
  for (const [index, field] of fields.entries()) {
    const [min, max] = bounds[index];
    const number = Number(values[field]);
    if (!String(values[field]).trim() || !Number.isInteger(number) || number < min || number > max) errors[field] = `Enter a whole number from ${min} to ${max}.`;
    normalized[field] = number;
  }
  if (normalized.newProblems === 0 && normalized.revisions === 0) errors.newProblems = 'Set at least one positive activity target.';
  if (normalized.preferredDifficulty && !difficulties.includes(normalized.preferredDifficulty)) errors.preferredDifficulty = 'Select a supported difficulty.';
  if (values.preferredTopics.length > 8) errors.preferredTopics = 'Choose at most eight topics.';
  if (values.placementInterests.length > 10) errors.placementInterests = 'Choose at most ten placement interests.';
  if (!validTimezone(normalized.timezone)) errors.timezone = 'Enter a valid IANA timezone, such as Asia/Kolkata.';
  const original = { ...preferences, timezone: preferences.pendingTimezone ?? preferences.timezone };
  const changes = Object.fromEntries(Object.entries(normalized).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(original[key])));
  return { errors, body: { expectedVersion: preferences.version, ...changes }, changed: Object.keys(changes).length > 0 };
}
