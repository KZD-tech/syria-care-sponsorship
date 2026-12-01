// The only file to change when connecting a WhatsApp provider.
// Secrets (Supabase, Edge Functions, Secrets):  WA_PROVIDER=cloud, WA_PHONE_NUMBER_ID, WA_ACCESS_TOKEN, WA_LANGUAGE (default "ms").
// NOT TESTED against a live account: written from Meta's WhatsApp Cloud API documentation. Check it with one message to yourself first.

export type SendInput = { to: string; template: string; params: string[] };
export type SendResult = { ok: boolean; id?: string; error?: string };

export const configured = () => Deno.env.get('WA_PROVIDER') === 'cloud' && Boolean(Deno.env.get('WA_PHONE_NUMBER_ID')) && Boolean(Deno.env.get('WA_ACCESS_TOKEN'));

export async function sendTemplate({ to, template, params }: SendInput): Promise<SendResult> {
  const phoneId = Deno.env.get('WA_PHONE_NUMBER_ID')!;
  const token = Deno.env.get('WA_ACCESS_TOKEN')!;
  const language = Deno.env.get('WA_LANGUAGE') ?? 'ms';
  const response = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'template',
      template: { name: template, language: { code: language }, components: [{ type: 'body', parameters: params.map(text => ({ type: 'text', text })) }] },
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) return { ok: false, error: String(body?.error?.message ?? `Ralat ${response.status}`).slice(0, 200) };
  return { ok: true, id: body?.messages?.[0]?.id };
}
