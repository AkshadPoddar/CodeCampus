import { difficulties } from './problems.js';

export function problemFormValues(problem) {
  return {
    title: problem?.title ?? '',
    difficulty: problem?.difficulty ?? 'easy',
    topics: problem?.topics ?? [],
    description: problem?.description ?? '',
    inputFormat: problem?.inputFormat ?? '',
    outputFormat: problem?.outputFormat ?? '',
    constraints: problem?.constraints.join('\n') ?? '',
    hints: problem?.hints.join('\n') ?? '',
    java: problem?.starterCode.java ?? '',
    timeLimitMs: String(problem?.timeLimitMs ?? 1000),
    memoryLimitMb: String(problem?.memoryLimitMb ?? 256),
  };
}

export function validateProblemForm(values) {
  const errors = [];
  const title = values.title.trim();
  const timeLimitMs = Number(values.timeLimitMs);
  const memoryLimitMb = Number(values.memoryLimitMb);
  const lines = (text) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const constraints = lines(values.constraints);
  const hints = lines(values.hints);
  if (title.length < 2 || title.length > 120) errors.push('Enter a title between 2 and 120 characters.');
  if (!difficulties.includes(values.difficulty)) errors.push('Select a difficulty.');
  if (values.topics.length > 10) errors.push('Select at most 10 topics.');
  if (values.description.length > 6000 || values.inputFormat.length > 1500 || values.outputFormat.length > 1500) {
    errors.push('Shorten the description, input format, or output format.');
  }
  if (values.java.length > 5000) errors.push('Keep Java starter code within 5,000 characters.');
  if (constraints.length > 12 || constraints.some((line) => line.length > 300)) {
    errors.push('Use up to 12 constraints of at most 300 characters each.');
  }
  if (hints.length > 8 || hints.some((line) => line.length > 300)) {
    errors.push('Use up to 8 hints of at most 300 characters each.');
  }
  if (!Number.isInteger(timeLimitMs) || timeLimitMs < 100 || timeLimitMs > 10000) {
    errors.push('Enter a whole-number time limit between 100 and 10,000 ms.');
  }
  if (!Number.isInteger(memoryLimitMb) || memoryLimitMb < 16 || memoryLimitMb > 1024) {
    errors.push('Enter a whole-number memory limit between 16 and 1,024 MB.');
  }
  return {
    errors,
    payload: {
      title, difficulty: values.difficulty, topics: values.topics, description: values.description,
      inputFormat: values.inputFormat, outputFormat: values.outputFormat, constraints, hints,
      starterCode: { java: values.java }, timeLimitMs, memoryLimitMb,
    },
  };
}

export function testCaseFormValues(item, order) {
  return {
    visibility: item?.visibility ?? 'sample',
    order: String(item?.order ?? order),
    input: item?.input ?? '',
    expectedOutput: item?.expectedOutput ?? '',
    explanation: item?.explanation ?? '',
  };
}

export function validateTestCaseForm(values, occupiedOrders) {
  const errors = [];
  const order = Number(values.order);
  if (!Number.isInteger(order) || order < 1 || order > 10000) errors.push('Enter an order from 1 to 10,000.');
  else if (occupiedOrders.includes(order)) errors.push('Another test case already uses this order.');
  if (!['sample', 'hidden'].includes(values.visibility)) errors.push('Choose sample or hidden.');
  if (values.input.length > 6000 || values.expectedOutput.length > 6000) {
    errors.push('Keep input and expected output within 6,000 characters each.');
  }
  if (values.explanation.length > 1000) errors.push('Keep the explanation within 1,000 characters.');
  return { errors, payload: { ...values, order } };
}
