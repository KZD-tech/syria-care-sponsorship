// Vercel's classic Node handler -> the Web Request/Response handler the functions were written with.
export function toNode() {
  return async (req, res) => {
    const handler = globalThis.__denoHandler;
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const type = String(req.headers['content-type'] || '');
    let body;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const parsed = req.body;
      if (parsed == null || parsed === '') body = undefined;
      else if (typeof parsed === 'string' || Buffer.isBuffer(parsed)) body = parsed;
      else if (type.includes('application/x-www-form-urlencoded')) body = new URLSearchParams(parsed).toString();
      else body = JSON.stringify(parsed);
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (v != null) headers.set(k, Array.isArray(v) ? v.join(', ') : String(v));
    headers.delete('content-length');
    const response = await handler(new Request(`https://${host}${req.url}`, { method: req.method, headers, body }));
    res.statusCode = response.status;
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.end(Buffer.from(await response.arrayBuffer()));
  };
}
