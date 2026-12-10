export const summaryFields = ['problemNumber', 'title', 'slug', 'difficulty', 'topics'];
export const detailFields = [
  ...summaryFields, 'description', 'constraints', 'inputFormat', 'outputFormat', 'hints',
  'supportedLanguages', 'starterCode', 'timeLimitMs', 'memoryLimitMb', 'judgeMode',
];
export const sampleFields = ['input', 'expectedOutput', 'explanation', 'order'];
const adminSummaryFields = [...summaryFields, 'status', 'updatedAt', 'publishedAt'];
export const adminDetailFields = [
  ...detailFields, 'status', 'publishedAt', 'updatedAt', 'createdAt', 'createdBy', 'updatedBy',
];

function pick(document, fields) {
  return Object.fromEntries(fields.map((field) => [field, document[field]]));
}

export function problemSummary(problem, administrator) {
  return administrator
    ? { id: String(problem._id), ...pick(problem, adminSummaryFields) }
    : pick(problem, summaryFields);
}

export function publicProblem(problem) {
  return {
    ...pick(problem, detailFields),
    starterCode: { java: problem.starterCode.java },
    sampleTestCases: problem.sampleTestCases.map((sample) => pick(sample, sampleFields)),
  };
}

export function adminProblem(problem, publication) {
  return { id: String(problem._id), ...pick(problem, adminDetailFields), publication };
}

export function adminTestCase(testCase) {
  return {
    id: String(testCase._id),
    ...pick(testCase, [...sampleFields, 'visibility', 'createdAt', 'updatedAt']),
  };
}
