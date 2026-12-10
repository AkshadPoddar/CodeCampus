import { protectedApi } from './api.js';

export const topicsUrl = '/problems/topics';
export const libraryUrl = '/problems';
export const adminProblemsUrl = '/admin/problems';
export const adminProblemUrl = (id) => `${adminProblemsUrl}/${id}`;
export const testCasesUrl = (id) => `${adminProblemUrl(id)}/test-cases`;

export async function readProblemData(url, signal) {
  const { data } = await protectedApi.get(url, { signal });
  return data.data;
}

export async function writeProblemData(method, url, body, signal) {
  const { data } = await protectedApi.request({ method, url, data: body, signal });
  return data.data;
}
