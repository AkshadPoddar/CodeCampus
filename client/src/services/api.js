import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 5000,
});

export async function fetchHealth(signal) {
  const response = await api.get('/health', { signal });
  if (response.data?.success !== true || response.data?.message !== 'CodeCampus API is running') {
    throw new Error('Unexpected health response');
  }
  return response.data;
}
