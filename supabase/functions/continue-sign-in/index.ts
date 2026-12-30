// supabase/functions/continue-sign-in/index.ts
//
// Signs in a new home-screen copy of the app with the one-time code the old
// copy made (0028_sign_in_codes.sql). Only the service role can turn a code
// into a sign-in, hence an Edge Function.
//
// The caller is signed out, so it is deployed with --no-verify-jwt: the code is
// the proof. What goes back is a Supabase sign-in token, which the app swaps
// for a session of its own. Nothing is emailed, and the old copy stays signed in.
import { createClient } from 'jsr:@supabase/supabase-js@2';

// Identical to delete-account's copy, which says why.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const code = (await req.json().catch(() => null))?.code;
  if (typeof code !== 'string' || !/^[0-9a-f]{64}$/.test(code)) return json({ error: 'BAD_CODE' }, 400);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // Never log the code, the email or the token.
  const { data: email, error: claimError } = await admin.rpc('claim_sign_in_code', { p_code: code });
  if (claimError) {
    console.error('continue-sign-in could not check a code:', claimError.message);
    return json({ error: 'FAILED' }, 500);
  }
  // Used, expired and never existed all read the same.
  if (!email) return json({ error: 'BAD_CODE' }, 400);

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !data.properties) {
    console.error('continue-sign-in could not make a sign-in:', error?.message);
    return json({ error: 'FAILED' }, 500);
  }
  return json({ token_hash: data.properties.hashed_token });
});
