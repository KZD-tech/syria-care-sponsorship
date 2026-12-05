import { afterEach, describe, expect, it, vi } from 'vitest';
import { toNode } from '../scripts/node-adapter.js';

afterEach(() => { delete globalThis.__denoHandler; vi.restoreAllMocks(); });

const run = async (req, handler) => {
  globalThis.__denoHandler = handler;
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.out = String(b); } };
  await toNode()(req, res);
  return res;
};

describe('Vercel adapter for the server functions', () => {
  it('passes a JSON body, the method, headers and URL to the web handler and writes its answer back', async () => {
    let seen;
    const res = await run({ method: 'POST', url: '/api/x?a=1', headers: { host: 'app.example', 'content-type': 'application/json', authorization: 'Bearer t', 'content-length': '999' }, body: { mode: 'status' } },
      async req => { seen = { url: req.url, method: req.method, auth: req.headers.get('authorization'), body: await req.json() }; return new Response(JSON.stringify({ ok: true }), { status: 201, headers: { 'Content-Type': 'application/json' } }); });
    expect(seen).toEqual({ url: 'https://app.example/api/x?a=1', method: 'POST', auth: 'Bearer t', body: { mode: 'status' } });
    expect(res.statusCode).toBe(201);
    expect(res.out).toBe('{"ok":true}');
    expect(res.headers['content-type']).toBe('application/json');
  });

  it('rebuilds a form-encoded body (Bayarcash callbacks) so the function can read it', async () => {
    let text = '';
    await run({ method: 'POST', url: '/api/bayarcash', headers: { host: 'h', 'content-type': 'application/x-www-form-urlencoded' }, body: { record_type: 'transaction', order_number: 'SCP1' } },
      async req => { text = await req.text(); return new Response('{}'); });
    expect(new URLSearchParams(text).get('record_type')).toBe('transaction');
    expect(new URLSearchParams(text).get('order_number')).toBe('SCP1');
  });

  it('sends no body with OPTIONS and answers 204', async () => {
    const res = await run({ method: 'OPTIONS', url: '/api/x', headers: { host: 'h', origin: 'https://o' } }, async req => new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': req.headers.get('origin') } }));
    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://o');
  });
});
