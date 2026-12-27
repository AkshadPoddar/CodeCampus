export const studentVerdicts = [
  'accepted', 'wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded',
  'memory_limit_exceeded', 'output_limit_exceeded', 'execution_error',
];

export const outputVerdicts = ['output_matched', 'output_differs', 'output_received_unverified', 'all_outputs_matched_unverified'];
export const practiceVerdicts = ['accepted_output_based', 'wrong_answer_output_based'];
export const inferredVerdicts = ['inferred_compilation_error', 'inferred_runtime_error'];
export const gradingMethods = ['output_based', 'verified_execution'];
export const verdicts = [
  ...studentVerdicts, ...outputVerdicts, ...practiceVerdicts, ...inferredVerdicts,
  'judge_error', 'quota_exceeded', 'cancelled', 'execution_completed',
];
export const verifiedOutcomes = [
  'accepted', 'wrong_answer', 'execution_completed', 'compilation_error', 'runtime_error',
  'time_limit_exceeded', 'memory_limit_exceeded',
];
export const verifiedSubmissionVerdicts = verifiedOutcomes.filter((verdict) => verdict !== 'execution_completed');
export const jobTypes = ['sample-run', 'custom-run', 'submission'];
export const jobStatuses = ['queued', 'running', 'completed', 'failed', 'cancelled'];
export const ordinaryPracticeMatch = { assessmentContext: null };

export const verifiedProgressMatch = { countsForProgress: true, verdict: { $in: verifiedSubmissionVerdicts } };
export const practiceCompletionMatch = {
  verdict: practiceVerdicts[0], gradingMethod: 'output_based', failureReason: null, totalCases: { $gt: 0 },
  $expr: { $and: ['executedCases', 'comparedCases', 'matchedCases'].map((field) => ({
    $eq: [`$${field}`, '$totalCases'],
  })) },
};

const messages = {
  accepted: 'All required cases passed.',
  wrong_answer: 'The output differed from the expected result.',
  compilation_error: 'The program did not compile.',
  runtime_error: 'The program stopped with a runtime error.',
  inferred_compilation_error: 'Inferred from JDoodle’s Java compiler diagnostics.',
  inferred_runtime_error: 'Inferred from JDoodle’s Java runtime diagnostics.',
  time_limit_exceeded: 'The program exceeded the execution time limit.',
  memory_limit_exceeded: 'The program exceeded the memory limit.',
  output_limit_exceeded: 'The program exceeded the output limit.',
  execution_error: 'The judge could not verify successful execution.',
  judge_error: 'The judge could not finish this evaluation. Try again later.',
  quota_exceeded: 'The daily code execution allowance has been reached. You can keep editing and try again after it resets.',
  cancelled: 'The evaluation was cancelled.',
  execution_completed: 'Execution completed.',
  output_matched: 'The returned output matched the expected output. Execution verification is unavailable.',
  output_differs: 'The returned output differed from the expected output. JDoodle can include diagnostics in that output.',
  output_received_unverified: 'JDoodle returned output or a diagnostic. Execution verification is unavailable.',
  all_outputs_matched_unverified: 'Every required output matched. This submission has no verified grading result.',
  accepted_output_based: 'Every required output matched. This submission counts toward practice progress.',
  wrong_answer_output_based: 'At least one returned output differed from the expected output.',
};

export function verdictMessage(verdict) {
  return messages[verdict] ?? null;
}

export function normalizeOutput(value) {
  return value.replaceAll('\r\n', '\n').replace(/[\t ]+(?=\n|$)/g, '').replace(/\n$/, '');
}

const runtimeHeader = /^Exception in thread "main" java\.lang\.(ArithmeticException|NullPointerException|ArrayIndexOutOfBoundsException|NumberFormatException|StackOverflowError)(?::.*)?$/;
const stackFrame = /^[ \t]*at [\w.$/@-]+\.[\w$<>]+\((?:[^():]+\.java(?::\d+)?|Native Method|Unknown Source)\)$/;
const compilerHeader = /^(?:[A-Za-z]:)?(?:[^:\r\n]*[\\/])?[\w.$-]+\.java:\d+:[ \t]+error:[ \t]+\S/;
const compilerCaret = /^[ \t]*\^$/;
const compilerSummary = /^[1-9]\d* errors?$/;

function inferJavaError(output) {
  const lines = output.trimEnd().split('\n');
  let header = lines.length - 1;
  while (header >= 0 && stackFrame.test(lines[header])) header -= 1;
  if (header >= 0 && header < lines.length - 1 && runtimeHeader.test(lines[header])) return 'inferred_runtime_error';
  if (compilerSummary.test(lines.at(-1)) && lines.some((line, index) => (
    compilerHeader.test(line) && compilerCaret.test(lines[index + 2] ?? '')
  ))) return 'inferred_compilation_error';
  return null;
}

export function caseVerdict(result, expectedOutput, limit) {
  if (result.truncated === true) return 'output_limit_exceeded';
  const unverified = result.status === 'unverified';
  if (result.status !== 'success' && !unverified) return verdicts.includes(result.status)
    && !['accepted', 'execution_completed', 'wrong_answer', ...outputVerdicts, ...practiceVerdicts, ...inferredVerdicts].includes(result.status)
    ? result.status : 'judge_error';
  if (typeof result.stdout !== 'string') return 'judge_error';
  if (Buffer.byteLength(result.stdout) > limit) return 'output_limit_exceeded';
  const hasExpectedOutput = expectedOutput !== undefined;
  const output = normalizeOutput(result.stdout);
  const matched = hasExpectedOutput && output === normalizeOutput(expectedOutput);
  if (unverified) {
    // JDoodle can return user-printed text in the same field; an expected match takes precedence.
    if (matched) return 'output_matched';
    return inferJavaError(output) ?? (hasExpectedOutput ? 'output_differs' : 'output_received_unverified');
  }
  if (!hasExpectedOutput) return 'execution_completed';
  return matched ? 'accepted' : 'wrong_answer';
}
