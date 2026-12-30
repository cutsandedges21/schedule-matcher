// supabase/functions/deliver-notifications/index.ts
//
// Sends what claim_notifications() hands over (migration 0021): push to every
// device the student turned on, or an email when no push got through. Called
// once a minute by pg_cron (supabase/setup/notifications_cron.sql), never by a
// browser, so there is no CORS and no user token. The caller proves itself
// with CRON_SECRET, and the function is deployed with --no-verify-jwt.
//
// Secrets:
//   CRON_SECRET                          shared with the cron job
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY  who the pushes come from
//   VAPID_SUBJECT                        mailto: address push services can reach
//   APP_URL                              https://www.schedulematcher.app
//   RESEND_API_KEY, EMAIL_FROM           optional; without them no email is sent
//
// scripts/turn-on-push.mjs makes and sets all but the last two, and deploys this.
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { emailContent, pushPayload, shouldEmail, type Notice } from './message.ts';
import { sendPush, type Subscription } from './webpush.ts';

interface Claimed extends Notice {
  want_email: boolean;
  email: string | null;
  subscriptions: Subscription[];
}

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

async function push(notice: Claimed): Promise<number> {
  const keys = {
    publicKey: env('VAPID_PUBLIC_KEY'),
    privateKey: env('VAPID_PRIVATE_KEY'),
    subject: env('VAPID_SUBJECT'),
  };
  if (!keys.publicKey || !keys.privateKey) return 0;
  const message = pushPayload(notice, env('APP_URL'));
  const results = await Promise.all(
    notice.subscriptions.map(async (s) => {
      try {
        const status = await sendPush(s, message, keys, { ttlSeconds: 12 * 60 * 60, urgency: 'high' });
        if (status >= 200 && status < 300) return true;
        // The browser unsubscribed or the app was removed. It never comes back.
        if (status === 404 || status === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint);
        } else {
          console.error('push failed', new URL(s.endpoint).host, status);
        }
      } catch (error) {
        console.error('push failed', (error as Error).message);
      }
      return false;
    })
  );
  return results.filter(Boolean).length;
}

async function email(notice: Claimed): Promise<boolean> {
  if (!env('RESEND_API_KEY') || !env('EMAIL_FROM') || !notice.email) return false;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env('EMAIL_FROM'), to: [notice.email], ...emailContent(notice, env('APP_URL')) }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) console.error('email failed', response.status);
  return response.ok;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (!env('CRON_SECRET') || !(await sameSecret(req.headers.get('x-cron-secret') ?? '', env('CRON_SECRET')))) {
    return json({ error: 'UNAUTHORIZED' }, 401);
  }

  const { data, error } = await admin.rpc('claim_notifications', { p_limit: 100 });
  if (error) {
    console.error('claim failed:', error.message);
    return json({ error: 'CLAIM_FAILED' }, 500);
  }

  let pushed = 0;
  let emailed = 0;
  await Promise.all(
    ((data ?? []) as Claimed[]).map(async (notice) => {
      try {
        const delivered = await push(notice);
        pushed += delivered;
        if (shouldEmail(notice.kind, notice.want_email, delivered) && (await email(notice))) emailed += 1;
      } catch (caught) {
        // One bad notice must not sink the batch: every row is already stamped.
        console.error('notice failed:', (caught as Error).message);
      }
    })
  );
  return json({ claimed: data?.length ?? 0, pushed, emailed });
});
