// supabase/functions/omnivox-connect/index.ts
//
// Tells the login server which student is asking. Never sees an Omnivox
// password: those go from the login box straight to that server.
//
//   { action: 'connect' }     -> { url, ticket } for the login box
//   { action: 'disconnect' }  -> the login server deletes the session
//
// The pilot is one account, OMNIVOX_OWNER_ID. Everyone else gets a 403.
//
// Secrets: OMNIVOX_OWNER_ID, OMNIVOX_TICKET_SECRET, OMNIVOX_CONNECTOR_URL
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { writeTicket } from './ticket.ts';

// The same list as extract-schedule, for the reason given there.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const env = (name: string) => Deno.env.get(name) ?? '';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  const [owner, secret, connector] = [env('OMNIVOX_OWNER_ID'), env('OMNIVOX_TICKET_SECRET'), env('OMNIVOX_CONNECTOR_URL')];
  if (!owner || !secret || !connector.startsWith('https://')) return json({ error: 'NOT_READY' }, 503);

  const token = req.headers.get('Authorization')?.replace('Bearer ', '');
  if (!token) return json({ error: 'UNAUTHORIZED' }, 401);
  const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));
  const { data: who, error } = await admin.auth.getUser(token);
  if (error || !who.user) return json({ error: 'UNAUTHORIZED' }, 401);
  const user = who.user.id;
  if (user !== owner) return json({ error: 'NOT_ENABLED' }, 403);

  const { action } = await req.json().catch(() => ({}));
  if (action === 'disconnect') {
    const ticket = await writeTicket(secret, { user, college: '', purpose: 'disconnect' });
    const done = await fetch(new URL('/disconnect', connector), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      signal: AbortSignal.timeout(10_000),
    }).then((r) => r.ok, () => false);
    if (!done) console.error('the login server did not confirm a disconnect');
    return json({ done });
  }
  if (action !== 'connect') return json({ error: 'BAD_REQUEST' }, 400);

  const { data: sync } = await admin.from('coursework_sync').select('enabled').eq('user_id', user).maybeSingle();
  if (!sync?.enabled) return json({ error: 'NOT_ENABLED' }, 403);
  const { data: profile } = await admin.from('profiles').select('school').eq('id', user).maybeSingle();
  return json({ url: connector, ticket: await writeTicket(secret, { user, college: profile?.school ?? '', purpose: 'connect' }) });
});
