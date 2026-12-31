// supabase/functions/omnivox-connect/ticket.ts
//
// The pass a student shows the login server (services/omnivox-connector, which
// checks it in tickets.mjs). It holds an id and a college, for two minutes.

export const TICKET_MS = 2 * 60_000;

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

export async function writeTicket(
  secret: string,
  about: { user: string; college: string; purpose: 'connect' | 'disconnect' },
  now = Date.now(),
): Promise<string> {
  const text = new TextEncoder();
  const body = base64url(text.encode(JSON.stringify({ ...about, until: now + TICKET_MS, id: crypto.randomUUID() })));
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `${body}.${base64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(body))))}`;
}
