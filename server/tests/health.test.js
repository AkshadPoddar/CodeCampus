import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

const config = { nodeEnv: 'test', corsOrigin: 'http://localhost:5173' };

describe('health endpoints', () => {
  it('returns exact liveness JSON without a database connection', async () => {
    const app = createApp({ config, databaseReady: () => false });
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, message: 'CodeCampus API is running' });
    expect(response.headers['content-type']).toMatch(/json/);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['x-powered-by']).toBeUndefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('reports database unavailability', async () => {
    const response = await request(createApp({ config, databaseReady: () => false }))
      .get('/api/v1/health/ready');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ success: false, message: 'Database is unavailable' });
  });

  it('reports a connected state (simulated, not an Atlas connectivity test)', async () => {
    const response = await request(createApp({ config, databaseReady: () => true }))
      .get('/api/v1/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, message: 'Database is ready' });
  });

  it('sets CORS for the configured origin', async () => {
    const response = await request(createApp({ config }))
      .get('/api/v1/health').set('Origin', config.corsOrigin);
    expect(response.headers['access-control-allow-origin']).toBe(config.corsOrigin);
  });

  it('does not grant a different origin access', async () => {
    const response = await request(createApp({ config }))
      .get('/api/v1/health').set('Origin', 'https://untrusted.example');
    expect(response.headers['access-control-allow-origin']).not.toBe('https://untrusted.example');
  });

  it('returns a JSON 404', async () => {
    const response = await request(createApp({ config })).get('/api/v1/missing');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ success: false, message: 'API route not found' });
  });

  it('rejects malformed JSON before routing', async () => {
    const response = await request(createApp({ config }))
      .post('/api/v1/missing').set('Content-Type', 'application/json').send('{broken');
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Invalid JSON request body');
  });

  it('enforces the request size limit', async () => {
    const response = await request(createApp({ config }))
      .post('/api/v1/missing').send({ text: 'x'.repeat(110000) });
    expect(response.status).toBe(413);
  });
});
