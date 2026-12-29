const localApi = 'http://localhost:5000/api/v1';
const apiPath = '/api/v1';

export class ApiConfigurationError extends Error {
  constructor() {
    super('Invalid API transport configuration. Check VITE_API_BASE_URL and the frontend HTTPS origin.');
    this.name = 'ApiConfigurationError';
  }
}

function isLoopback(hostname) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}

export function resolveApiBaseUrl(value, mode) {
  const baseURL = mode !== 'release' && (value === undefined || value === '') ? localApi : value;
  if (baseURL === apiPath) return baseURL;

  try {
    const url = new URL(baseURL);
    if (baseURL === `${url.origin}${apiPath}` && (url.protocol === 'https:' || (mode !== 'release' && url.protocol === 'http:'))
      && (mode !== 'local-preview' || isLoopback(url.hostname))) return baseURL;
  } catch {
    // URL parsing errors may contain the supplied value.
  }
  throw new ApiConfigurationError();
}

export function assertApiRequest(request, baseURL, mode, pageUrl) {
  try {
    const page = new URL(pageUrl ?? (mode === 'development' ? 'http://localhost:5173' : ''));
    const endpoint = new URL(baseURL, page);
    if (request.baseURL !== baseURL || typeof request.url !== 'string'
      || !request.url.startsWith('/') || request.url.startsWith('//') || request.url.includes('\\')) {
      throw new ApiConfigurationError();
    }
    const target = new URL(`${baseURL}${request.url}`, page);
    if (!['http:', 'https:'].includes(page.protocol) || target.origin !== endpoint.origin
      || !target.pathname.startsWith(`${apiPath}/`)
      || (mode === 'release' && page.protocol !== 'https:')
      || (page.protocol === 'https:' && target.protocol !== 'https:')
      || (mode === 'local-preview' && !isLoopback(page.hostname))) {
      throw new ApiConfigurationError();
    }
  } catch {
    throw new ApiConfigurationError();
  }
}
