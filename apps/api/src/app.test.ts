import { describe, expect, it } from 'vitest';
import { createApp } from './app';

const up = () => Promise.resolve();
const down = () => Promise.reject(new Error('connect ECONNREFUSED 10.0.0.5:5432 password=secret'));

describe('GET /health', () => {
  it('answers without touching the database', async () => {
    let asked = false;
    const app = createApp({
      checkDatabase: () => {
        asked = true;
        return Promise.resolve();
      },
    });
    const response = await app.request('/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(asked).toBe(false);
  });
});

describe('GET /ready', () => {
  it('is ready when the database answers', async () => {
    const response = await createApp({ checkDatabase: up }).request('/ready');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ready' });
  });

  it('is 503 when the database does not answer, and says nothing about why', async () => {
    const response = await createApp({ checkDatabase: down }).request('/ready');
    expect(response.status).toBe(503);
    const body = await response.text();
    expect(JSON.parse(body)).toEqual({ status: 'not-ready' });
    expect(body).not.toMatch(/secret|ECONNREFUSED|5432/);
  });
});

describe('every response', () => {
  it('carries the basic security headers and sets no cookie', async () => {
    const response = await createApp({ checkDatabase: up }).request('/health');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(response.headers.get('referrer-policy')).toBe('no-referrer');
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('is 404 for anything not defined', async () => {
    const response = await createApp({ checkDatabase: up }).request('/nothing-here');
    expect(response.status).toBe(404);
  });
});
