import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env?.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 5000,
});

export const protectedApi = axios.create({ baseURL: api.defaults.baseURL, timeout: api.defaults.timeout });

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
