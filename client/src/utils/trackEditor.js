import { categories } from './phase6.js';
import { difficulties } from './problems.js';

export const trackLimits = { modules: 10, perModule: 20, totalProblems: 80, objectives: 10, prerequisites: 24 };
export function trackFormValues(track) {
  return { title: track?.title ?? '', slug: track?.slug ?? '', description: track?.description ?? '', category: track?.category ?? 'general',
    companyLabel: track?.companyLabel ?? '', difficulty: track?.difficulty ?? 'easy', estimatedDurationDays: String(track?.estimatedDurationDays ?? 30),
    prerequisites: track?.prerequisites ?? [], objectives: track?.objectives?.join('\n') ?? '',
    modules: (track?.modules ?? []).map((module, index) => ({ clientId: `module-${index}`, title: module.title, description: module.description,
      problems: module.problems.map((entry) => ({ problemId: entry.problemId, required: entry.required, problem: entry.problem, availability: entry.availability })) })) };
}
export const trackProblemIds = (modules) => modules.flatMap(({ problems }) => problems.map(({ problemId }) => problemId));
export function addProblemReference(modules, moduleId, problem) {
  if (trackProblemIds(modules).includes(problem.id) || trackProblemIds(modules).length >= trackLimits.totalProblems) return modules;
  return modules.map((module) => module.clientId === moduleId && module.problems.length < trackLimits.perModule
    ? { ...module, problems: [...module.problems, { problemId: problem.id, required: true, problem, availability: problem.status === 'published' ? 'available' : 'unavailable' }] } : module);
}
export function moveItem(items, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= items.length) return items;
  const next = [...items]; [next[index], next[target]] = [next[target], next[index]]; return next;
}
export function trackActions(status) {
  if (status === 'draft') return ['publish', 'archive'];
  if (status === 'published') return ['revise', 'archive'];
  return [];
}
export function validateTrack(values, track) {
  const errors = {};
  const title = values.title.trim();
  const description = values.description.trim();
  const companyLabel = values.companyLabel.trim();
  const duration = Number(values.estimatedDurationDays);
  const objectives = values.objectives.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
  if (title.length < 2 || title.length > 120) errors.title = 'Enter a title of 2–120 characters.';
  if (!track && (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.slug) || values.slug.length > 100)) errors.slug = 'Use a lowercase URL slug (letters, numbers, hyphens; up to 100 characters).';
  if (description.length > 2000) errors.description = 'Use up to 2,000 characters.';
  if (!categories.includes(values.category)) errors.category = 'Choose a category.';
  if (values.category === 'company-style' && (!companyLabel || companyLabel.length > 80)) errors.companyLabel = 'Enter an independent company-style label (1–80 characters).';
  if (!difficulties.includes(values.difficulty)) errors.difficulty = 'Choose a difficulty.';
  if (!Number.isInteger(duration) || duration < 1 || duration > 365) errors.estimatedDurationDays = 'Enter a whole number from 1 to 365.';
  if (values.prerequisites.length > trackLimits.prerequisites || new Set(values.prerequisites).size !== values.prerequisites.length) errors.prerequisites = 'Choose up to 24 distinct topics.';
  if (objectives.length > trackLimits.objectives || objectives.some((value) => value.length > 200)) errors.objectives = 'Use up to 10 objectives with at most 200 characters each.';
  const ids = trackProblemIds(values.modules);
  if (values.modules.length > trackLimits.modules || ids.length > trackLimits.totalProblems || new Set(ids).size !== ids.length) errors.modules = 'Use at most 10 modules and 80 distinct problems.';
  values.modules.forEach((module, index) => {
    if (module.title.trim().length < 2 || module.title.trim().length > 120) errors[`modules.${index}.title`] = 'Enter a module title of 2–120 characters.';
    if (module.description.trim().length > 500) errors[`modules.${index}.description`] = 'Use up to 500 characters.';
    if (module.problems.length > trackLimits.perModule) errors[`modules.${index}.problems`] = 'Use up to 20 problems per module.';
  });
  const payload = { title, description, category: values.category, companyLabel: values.category === 'company-style' ? companyLabel : null,
    difficulty: values.difficulty, estimatedDurationDays: duration, prerequisites: values.prerequisites, objectives,
    modules: values.modules.map(({ title, description, problems }) => ({ title: title.trim(), description: description.trim(), problems: problems.map(({ problemId, required }) => ({ problemId, required })) })),
    ...(track ? { expectedVersion: track.editVersion } : { slug: values.slug }) };
  return { errors, payload };
}
