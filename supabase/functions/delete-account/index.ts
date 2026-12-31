// supabase/functions/delete-account/index.ts
//
// Deleting an account means deleting the auth.users row, and only the service
// role can do that — the browser's publishable key cannot, at any RLS setting.
// Hence an Edge Function: it re-derives the caller's id from their own JWT and
// deletes exactly that user, never an id supplied in the request body.
//
// The database follows by cascade:
//   auth.users -> profiles -> classes, friendships (both sides)
//   auth.users -> extraction_log
// Files do not. The student's photos (0025) and the files they shared in spaces
// (0031) are deleted here first, so nothing is left behind with no owner. The
// app does this too before it calls; this copy is for anyone who calls the
// function another way.
import { createClient } from 'jsr:@supabase/supabase-js@2';

// Mirrors the SDK's canonical header list, byte for byte. supabase.functions
// .invoke() always sends apikey and x-client-info alongside authorization and
// content-type; omitting any of them fails the CORS preflight and silently
// blocks every browser call. Keep this identical to omnivox-connect's copy.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-retry-count, traceparent, tracestate, baggage',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return json({ error: 'UNAUTHORIZED' }, 401);

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  );

  const token = authHeader.replace('Bearer ', '');
  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData.user) return json({ error: 'UNAUTHORIZED' }, 401);

  // The id comes from the verified token, never from the request body. A body
  // parameter here would be a trivial "delete any account you can name" hole.
  const userId = userData.user.id;

  const photos = admin.storage.from('avatars');
  const { data: files, error: listError } = await photos.list(userId, { limit: 1000 });
  // No bucket means 0025 has not been run, so there are no photos either.
  if (listError && !/bucket not found/i.test(listError.message)) {
    console.error('delete-account could not list photos:', listError.message);
    return json({ error: 'DELETE_FAILED' }, 500);
  }
  if (files?.length) {
    const { error: removeError } = await photos.remove(files.map((file) => `${userId}/${file.name}`));
    if (removeError) {
      console.error('delete-account could not delete photos:', removeError.message);
      return json({ error: 'DELETE_FAILED' }, 500);
    }
  }

  // Asked as the student, because the answer depends on who is asking.
  const asStudent = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: shared, error: sharedError } = await asStudent.rpc('my_space_files');
  // No function means 0031 has not been run, so there are no files either.
  if (sharedError && sharedError.code !== 'PGRST202') {
    console.error('delete-account could not list shared files:', sharedError.message);
    return json({ error: 'DELETE_FAILED' }, 500);
  }
  if (shared?.length) {
    const { error: removeError } = await admin.storage.from('space-files').remove(shared as string[]);
    if (removeError) {
      console.error('delete-account could not delete shared files:', removeError.message);
      return json({ error: 'DELETE_FAILED' }, 500);
    }
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);

  if (deleteError) {
    // Never echo the raw message back to the browser — it can carry internal
    // schema detail. Log it server-side and return a flat code.
    console.error('delete-account failed:', deleteError.message);
    return json({ error: 'DELETE_FAILED' }, 500);
  }

  return json({ ok: true });
});
