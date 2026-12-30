import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolveApiBaseUrl } from './src/config/apiConfig.js';

export default defineConfig(({ command, mode, isPreview }) => {
  const apiMode = command === 'build' ? (mode === 'local-preview' ? 'local-preview' : 'release') : 'development';
  const environment = loadEnv(mode, fileURLToPath(new URL('.', import.meta.url)), 'VITE_');
  if (apiMode === 'release' && !isPreview
    && Object.keys(environment).some((name) => name !== 'VITE_API_BASE_URL')) {
    throw new Error('Unexpected public Vite environment variable. Only VITE_API_BASE_URL is supported.');
  }
  const baseURL = isPreview ? null : resolveApiBaseUrl(environment.VITE_API_BASE_URL, apiMode);
  return {
    plugins: [react(), tailwindcss()],
    // The only public application configuration is explicitly defined below.
    envPrefix: [],
    define: {
      __CODECAMPUS_API_MODE__: JSON.stringify(apiMode),
      __CODECAMPUS_API_BASE_URL__: JSON.stringify(baseURL),
    },
  };
});
