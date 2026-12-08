import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { ApiError } from '../src/utils/ApiError.js';
import { asyncHandler } from '../src/utils/asyncHandler.js';

function testApp(handler) {
  const app = express();
  app.set('env', 'production');
  app.locals.logger = { error: vi.fn() };
  app.get('/test', asyncHandler(handler));
  app.use(errorHandler);
  return app;
}

describe('central error handling', () => {
  it('hides unexpected async errors and logs without leaking their contents', async () => {
    const app = testApp(async () => { throw new Error('SECRET_DATABASE_PASSWORD'); });
    const response = await request(app).get('/test');
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: 'Internal server error' });
    expect(JSON.stringify(app.locals.logger.error.mock.calls)).not.toContain('SECRET_DATABASE_PASSWORD');
  });

  it('forwards synchronous errors and preserves safe client errors', async () => {
    const response = await request(testApp(() => { throw new ApiError(403, 'Access denied'); })).get('/test');
    expect(response.status).toBe(403);
    expect(response.body).toEqual({ success: false, message: 'Access denied' });
  });

  it('normalizes Zod validation errors', async () => {
    const response = await request(testApp(() => z.object({ name: z.string() }).parse({}))).get('/test');
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation failed');
    expect(response.body.errors[0].field).toBe('name');
  });
});
