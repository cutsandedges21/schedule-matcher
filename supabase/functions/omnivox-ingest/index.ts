// supabase/functions/omnivox-ingest/index.ts
//
// Takes tests, due dates, community events and class times from
// services/omnivox-connector and writes them for one student (migration 0027).
// Never called by a browser, so there is no CORS and no user token: the caller
// proves itself with a shared secret, and the function is deployed with
// --no-verify-jwt.
//
// It writes for OMNIVOX_OWNER_ID and nobody else. The request cannot name a
// student, and the database refuses one who does not have sync switched on.
//
// Secrets:
//   OMNIVOX_INGEST_SECRET   shared with the connector
//   OMNIVOX_OWNER_ID        the profile id everything is written for
//
// Logs hold counts and error codes. Never a title.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { checkPayload } from './payload.ts';

/** 1000 items at their longest are under this. */
const MAX_BYTES = 1_000_000;

const env = (name: string) => Deno.env.get(name) ?? '';
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

async function sameSecret(given: string, expected: string): Promise<boolean> {
  // Compare digests, so the time taken says nothing about the secret.
  const digest = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

const admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'));

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  const secret = env('OMNIVOX_INGEST_SECRET');
  const owner = env('OMNIVOX_OWNER_ID');
  if (!secret || !owner || !(await sameSecret(req.headers.get('x-omnivox-secret') ?? '', secret))) {
    return json({ error: 'UNAUTHORIZED' }, 401);
  }

  const text = await req.text();
  if (text.length > MAX_BYTES) return json({ error: 'TOO_LARGE' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: 'BAD_JSON' }, 400);
  }
  const checked = checkPayload(body, Date.now());
  if (!checked.ok) {
    console.error('refused:', checked.error);
    return json({ error: checked.error }, 400);
  }

  const { payload } = checked;
  // The connector asks this to know when to forget a student: we can't always reach it.
  if ('status' in payload && payload.status === 'still_on') {
    const { data, error } = await admin.from('coursework_sync').select('enabled').eq('user_id', owner).maybeSingle();
    if (error) return json({ error: 'READ_FAILED' }, 500);
    return data?.enabled ? json({ status: 'still_on' }) : json({ error: 'NOT_ENABLED' }, 409);
  }
  const { data, error } =
    'status' in payload
      ? await admin.rpc('mark_coursework_sync', { p_user: owner, p_status: payload.status })
      : await admin.rpc('replace_coursework', { p_user: owner, p_items: payload.items, p_schedule: payload.schedule });
  if (error) {
    // The code only: a constraint's message can quote the row.
    const off = error.message === 'coursework_not_enabled';
    console.error('write failed:', off ? 'not enabled' : error.code);
    return off ? json({ error: 'NOT_ENABLED' }, 409) : json({ error: 'WRITE_FAILED' }, 500);
  }
  if ('status' in payload) return json({ status: payload.status });
  console.log('saved:', data);
  return json({ saved: data });
});
