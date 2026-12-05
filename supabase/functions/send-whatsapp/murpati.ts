// Murpati (WhatsApp through the user's own number). Secrets: MURPATI_API_KEY (sk_...), MURPATI_SESSION_ID (sess_...).
// https://api.murpati.com/v1 ; the key goes in the X-API-Key header only. Free text is allowed (no pre-approved templates).
export const murpatiConfigured = () => Boolean(Deno.env.get('MURPATI_API_KEY')) && Boolean(Deno.env.get('MURPATI_SESSION_ID'));

const BASE = 'https://api.murpati.com/v1';
const headers = () => ({ 'X-API-Key': Deno.env.get('MURPATI_API_KEY')!, 'Content-Type': 'application/json' });
const errorText = (body: Record<string, unknown>, status: number) => String(body?.error ?? `Ralat ${status}`).slice(0, 200);

/** null when the session is online; otherwise a readable reason. */
export async function murpatiReady(): Promise<string | null> {
  const id = Deno.env.get('MURPATI_SESSION_ID')!;
  const res = await fetch(`${BASE}/sessions/${encodeURIComponent(id)}/status`, { headers: headers() }).catch(() => null);
  if (!res) return 'Murpati tidak dapat dihubungi.';
  const body = await res.json().catch(() => ({}));
  if (!res.ok) return errorText(body, res.status);
  if (body.status === 'connected') return null;
  if (body.status === 'disconnected') {
    const re = await fetch(`${BASE}/sessions/${encodeURIComponent(id)}/reconnect`, { method: 'POST', headers: headers(), signal: AbortSignal.timeout(35_000) }).catch(() => null);
    const rb = await re?.json().catch(() => ({}));
    if (re?.ok && (rb?.status === 'reconnecting' || rb?.status === 'already_connected')) return null;
  }
  return 'Sesi WhatsApp Murpati tidak bersambung. Sila semak di murpati.com/devices.';
}

export async function murpatiSend(to: string, message: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const res = await fetch(`${BASE}/messages/send`, { method: 'POST', headers: headers(), body: JSON.stringify({ session_id: Deno.env.get('MURPATI_SESSION_ID'), to, message }), signal: AbortSignal.timeout(30_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) return { ok: false, error: errorText(body, res.status) };
  return { ok: true, id: body.message_id };
}

/** A document (PDF) with a caption. `base64` is the file itself. */
export async function murpatiSendDocument(to: string, caption: string, base64: string): Promise<{ ok: boolean; id?: string; error?: string }> {
  const res = await fetch(`${BASE}/messages/send-media`, { method: 'POST', headers: headers(), body: JSON.stringify({ session_id: Deno.env.get('MURPATI_SESSION_ID'), to, media_base64: base64, caption }), signal: AbortSignal.timeout(45_000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) return { ok: false, error: errorText(body, res.status) };
  return { ok: true, id: body.message_id };
}
