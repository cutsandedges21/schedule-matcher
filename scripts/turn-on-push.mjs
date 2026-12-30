// scripts/turn-on-push.mjs
//
// Turns on phone notifications for the live app, in one go:
//
//   npx supabase login               once, opens a browser
//   node scripts/turn-on-push.mjs    then commit .env.production and push
//
// It makes the two keys and the cron secret, gives them to Supabase, deploys
// deliver-notifications, starts the every-minute job, and checks that the
// function answers. Private values go to Supabase only. They are never printed,
// and the files that carry them there are outside this folder and deleted.
//
// Safe to run again. The keys are kept (a new pair would switch every phone off
// until its owner next opens the app), the cron secret is replaced.

import { spawnSync } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_KEY_FILE = path.join(ROOT, '.env.production');
const APP_URL = 'https://www.schedulematcher.app';
const CONTACT = 'mailto:schedulematcher.info@gmail.com';
const FUNCTION = 'deliver-notifications';

/** Anything in here is blanked out of whatever gets printed. */
const secrets = [];
const hide = (text) => secrets.reduce((out, secret) => out.replaceAll(secret, '[hidden]'), text);

/** An expected stop: said in words, without a stack trace. */
class Stop extends Error {}

const readEnv = (file, name) =>
  existsSync(file) ? (readFileSync(file, 'utf8').match(new RegExp(`^${name}=[ \\t]*["']?([^"'\\s]+)`, 'm'))?.[1] ?? '') : '';

function projectRef() {
  const ref = process.argv[2] ?? readEnv(path.join(ROOT, '.env.local'), 'VITE_SUPABASE_URL').match(/^https:\/\/([a-z]+)\.supabase\.co/)?.[1];
  if (/^[a-z]{20}$/.test(ref ?? '')) return ref;
  throw new Stop(
    'Which Supabase project? .env.local has no VITE_SUPABASE_URL to read it from.\n' +
      'Give the 20 letters from its address: node scripts/turn-on-push.mjs abcdefghijklmnopqrst',
  );
}

/** One line, because npx is a script on Windows and needs a shell. Never put a secret in `args`: npm logs them. */
function supabase(args) {
  const result = spawnSync(`npx --yes supabase@3 ${args} --agent no`, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (result.status === 0) return result.stdout;
  if (/access token|supabase login|unauthorized|\b401\b/i.test(output)) {
    throw new Stop('You are not signed in to Supabase. Run this, then start again:\n\n  npx supabase login');
  }
  throw new Stop(`Supabase refused "${args.split(' ').slice(0, 2).join(' ')}":\n\n${hide(output).trim()}`);
}

function newKeys() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { x, y, d } = privateKey.export({ format: 'jwk' });
  const point = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')]);
  return { publicKey: point.toString('base64url'), privateKey: d };
}

function savePublicKey(key) {
  const line = `VITE_VAPID_PUBLIC_KEY=${key}`;
  const before = existsSync(PUBLIC_KEY_FILE) ? readFileSync(PUBLIC_KEY_FILE, 'utf8') : '';
  const after = /^VITE_VAPID_PUBLIC_KEY=.*$/m.test(before)
    ? before.replace(/^VITE_VAPID_PUBLIC_KEY=.*$/m, line)
    : `${before && !before.endsWith('\n') ? `${before}\n` : before}# Public by design. Its private half is a Supabase secret. Written by scripts/turn-on-push.mjs.\n${line}\n`;
  writeFileSync(PUBLIC_KEY_FILE, after);
}

/** A new secret can take a few seconds to reach the function. */
async function answers(url, secret) {
  let last = '';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 5000));
    try {
      const response = await fetch(url, { method: 'POST', headers: { 'x-cron-secret': secret }, signal: AbortSignal.timeout(20_000) });
      if (response.ok) return;
      last = `${response.status} ${(await response.text()).slice(0, 200)}`;
    } catch (error) {
      last = error.message;
    }
  }
  throw new Stop(
    `Everything is set, but the function does not answer as it should: ${hide(last)}\n` +
      `Look at Edge Functions, ${FUNCTION}, Logs in the Supabase dashboard, then run this again.`,
  );
}

async function main(folder) {
  const ref = projectRef();
  const remote = `--remote=${ref}`;
  const file = (name, text) => {
    const full = path.join(folder, name);
    writeFileSync(full, text, { mode: 0o600 });
    return `"${full}"`;
  };
  const step = (text) => console.log(`- ${text}`);
  console.log(`Turning on notifications for ${ref}. The first run takes a few minutes.`);

  step('Checking that you are signed in');
  const already = supabase(`secrets list ${remote} -o json`);

  step('Checking the database');
  const tables = file('check.sql', `select to_regclass('public.push_subscriptions') is not null as "pushReady";`);
  if (!/"pushReady":\s*true/.test(supabase(`db query ${remote} --read-only -o json --file ${tables}`))) {
    throw new Stop('The database is missing supabase/migrations/0021_push_email.sql. Run every migration up to 0024 first.');
  }

  step('Friend requests: supabase/migrations/0026_friend_notifications.sql');
  supabase(`db query ${remote} --yes --file "${path.join(ROOT, 'supabase/migrations/0026_friend_notifications.sql')}"`);

  const cronSecret = randomBytes(32).toString('base64url');
  secrets.push(cronSecret);
  const settings = [`CRON_SECRET=${cronSecret}`, `VAPID_SUBJECT=${CONTACT}`, `APP_URL=${APP_URL}`];
  const kept = readEnv(PUBLIC_KEY_FILE, 'VITE_VAPID_PUBLIC_KEY');
  const keep = kept !== '' && already.includes('"VAPID_PRIVATE_KEY"') && already.includes('"VAPID_PUBLIC_KEY"');
  const keys = keep ? null : newKeys();
  if (keys) {
    secrets.push(keys.privateKey);
    settings.push(`VAPID_PUBLIC_KEY=${keys.publicKey}`, `VAPID_PRIVATE_KEY=${keys.privateKey}`);
  }

  step(keep ? 'Setting a new cron secret (the keys stay the same)' : 'Making the keys and giving them to Supabase');
  supabase(`secrets set ${remote} --yes --env-file ${file('secrets.env', `${settings.join('\n')}\n`)}`);
  if (keys) savePublicKey(keys.publicKey);

  step(`Deploying ${FUNCTION}`);
  supabase(`functions deploy ${FUNCTION} ${remote} --no-verify-jwt --use-api --yes`);

  step('Starting the every-minute job');
  const cron = readFileSync(path.join(ROOT, 'supabase/setup/notifications_cron.sql'), 'utf8')
    .replaceAll('YOUR-PROJECT-REF', ref)
    .replaceAll('YOUR-CRON-SECRET', cronSecret);
  supabase(`db query ${remote} --yes --file ${file('cron.sql', cron)}`);

  step('Asking the function to send whatever is waiting');
  await answers(`https://${ref}.supabase.co/functions/v1/${FUNCTION}`, cronSecret);

  console.log(
    '\nThe server is ready. One thing left: the app needs the public key, which is now in .env.production.\n' +
      'Commit that file and push. Vercel then builds the app with notifications on.\n\n' +
      '  git add .env.production\n  git commit -m "Turn on phone notifications"\n  git push\n\n' +
      'If Vercel already has a VITE_VAPID_PUBLIC_KEY variable, delete it there: it would win over the file.',
  );
}

const folder = mkdtempSync(path.join(os.tmpdir(), 'turn-on-push-'));
try {
  await main(folder);
} catch (error) {
  console.error(`\nStopped. ${error instanceof Stop ? error.message : hide(error.stack)}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
