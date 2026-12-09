import { api } from './api.js';

let pendingRefresh;
let cookieQueue = Promise.resolve();

function withCookieLock(callback) {
  // Web Locks serialize cookie updates across tabs. The queue also covers browsers without Web Locks.
  const operation = cookieQueue.then(() => globalThis.navigator?.locks
    ? navigator.locks.request('codecampus-auth-cookie', callback)
    : callback());
  cookieQueue = operation.catch(() => {});
  return operation;
}

function postWithCookie(path, body) {
  return withCookieLock(async () => {
    const response = await api.post(path, body, { withCredentials: true });
    return response.data.data;
  });
}

export async function registerStudent(input) {
  const response = await api.post('/auth/register', input);
  return response.data.data.user;
}

export function logIn(input) {
  return postWithCookie('/auth/login', input);
}

export function refreshSession() {
  pendingRefresh ??= postWithCookie('/auth/refresh').finally(() => { pendingRefresh = undefined; });
  return pendingRefresh;
}

export function logOut() {
  return postWithCookie('/auth/logout');
}
