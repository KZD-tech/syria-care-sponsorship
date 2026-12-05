import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ token: 'jwt-1' }));
vi.mock('./supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: session.token ? { access_token: session.token } : null } }) }, functions: { invoke: vi.fn() } } }));
import { callFunction } from './functionsApi';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); session.token = 'jwt-1'; });

describe('callFunction', () => {
  it('posts to /api/<name> with the signed-in token and returns { data }', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await callFunction('send-email', { mode: 'preview' });
    expect(r).toEqual({ data: { ok: 1 }, error: null });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/send-email');
    expect(init.headers.Authorization).toBe('Bearer jwt-1');
    expect(JSON.parse(init.body)).toEqual({ mode: 'preview' });
  });

  it('works without a session (public pay page) and sends no Authorization header', async () => {
    session.token = '';
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await callFunction('bayarcash', { mode: 'create' });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  });

  it('returns an error whose context is the Response, so the server message can be read', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Anda tiada kebenaran.' }), { status: 403 })));
    const { data, error } = await callFunction('send-email', {});
    expect(data).toBeNull();
    expect((await error.context.json()).error).toBe('Anda tiada kebenaran.');
  });

  it('reports a failed connection as an error without a Response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')));
    const { error } = await callFunction('bayarcash', {});
    expect(error.context).toBeNull();
  });
});
