import axios from 'axios';
import { assertApiRequest, resolveApiBaseUrl } from '../config/apiConfig.js';

/* global __CODECAMPUS_API_MODE__, __CODECAMPUS_API_BASE_URL__ */
// Native Node tests run without Vite's build-time constants.
const apiMode = typeof __CODECAMPUS_API_MODE__ === 'undefined' ? 'development' : __CODECAMPUS_API_MODE__;
const configuredUrl = typeof __CODECAMPUS_API_BASE_URL__ === 'undefined' ? undefined : __CODECAMPUS_API_BASE_URL__;

export function createApiClient(value, mode, getPageUrl = () => globalThis.location?.href) {
  const baseURL = resolveApiBaseUrl(value, mode);
  const client = axios.create({
    baseURL,
    timeout: 5000,
    // The browser fetch adapter can refuse redirects before credentials are forwarded.
    ...(mode === 'development' ? {} : { adapter: 'fetch', fetchOptions: { redirect: 'error' } }),
  });
  client.interceptors.request.use((request) => {
    assertApiRequest(request, baseURL, mode, getPageUrl());
    return request;
  });
  return client;
}

export const api = createApiClient(configuredUrl, apiMode);
export const protectedApi = createApiClient(configuredUrl, apiMode);

export function installAuthInterceptors({ getAuth, refresh }) {
  const requestId = protectedApi.interceptors.request.use((request) => {
    const { accessToken, generation } = getAuth();
    request.authGeneration = generation;
    if (accessToken) request.headers.set('Authorization', `Bearer ${accessToken}`);
    return request;
  });

  const responseId = protectedApi.interceptors.response.use(undefined, async (error) => {
    const request = error.config;
    const current = getAuth();
    if (error.response?.status !== 401 || !request || request.authRetried || request.signal?.aborted
      || request.authGeneration !== current.generation || !current.accessToken) throw error;

    request.authRetried = true;
    if (request.headers.get('Authorization') === `Bearer ${current.accessToken}`) await refresh();
    const latest = getAuth();
    if (!latest.accessToken || latest.generation !== current.generation || request.signal?.aborted) throw error;
    return protectedApi.request(request);
  });

  return () => {
    protectedApi.interceptors.request.eject(requestId);
    protectedApi.interceptors.response.eject(responseId);
  };
}

export async function fetchHealth(signal) {
  const response = await api.get('/health', { signal });
  if (response.data?.success !== true || response.data?.message !== 'CodeCampus API is running') {
    throw new Error('Unexpected health response');
  }
  return response.data;
}
