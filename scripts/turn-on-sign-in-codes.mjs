// scripts/turn-on-sign-in-codes.mjs
//
// Lets a second home-screen copy of the app open signed in:
//
//   npx supabase login                        once, opens a browser
//   node scripts/turn-on-sign-in-codes.mjs
//
// It runs supabase/migrations/0028_sign_in_codes.sql, deploys continue-sign-in
// and checks that it answers. Safe to run again. Until it has run, the app asks
// people to sign in again, as it always did.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FUNCTION = 'continue-sign-in';

/** An expected stop: said in words, without a stack trace. */
class Stop extends Error {}

function projectRef() {
  const env = path.join(ROOT, '.env.local');
  const ref = process.argv[2] ?? (existsSync(env) ? readFileSync(env, 'utf8').match(/^VITE_SUPABASE_URL=\s*["']?https:\/\/([a-z]+)\.supabase\.co/m)?.[1] : null);
  if (/^[a-z]{20}$/.test(ref ?? '')) return ref;
  throw new Stop(
    'Which Supabase project? .env.local has no VITE_SUPABASE_URL to read it from.\n' +
      'Give the 20 letters from its address: node scripts/turn-on-sign-in-codes.mjs abcdefghijklmnopqrst',
  );
}

/** One line, because npx is a script on Windows and needs a shell. */
function supabase(args) {
  const result = spawnSync(`npx --yes supabase@3 ${args} --agent no`, { cwd: ROOT, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  if (result.status === 0) return result.stdout;
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if (/access token|supabase login|unauthorized|\b401\b/i.test(output)) {
    throw new Stop('You are not signed in to Supabase. Run this, then start again:\n\n  npx supabase login');
  }
  throw new Stop(`Supabase refused "${args.split(' ').slice(0, 2).join(' ')}":\n\n${output.trim()}`);
}

/** A made-up code has to be refused, by the function and not by something in front of it. */
async function refusesNonsense(url) {
  let last = '';
  for (let attempt = 0; attempt < 6; attempt += 1) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, 5000));
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: '0'.repeat(64) }),
        signal: AbortSignal.timeout(20_000),
      });
      const text = await response.text();
      if (response.status === 400 && text.includes('BAD_CODE')) return;
      last = `${response.status} ${text.slice(0, 200)}`;
    } catch (error) {
      last = error.message;
    }
  }
  throw new Stop(`It is deployed, but does not answer as it should: ${last}\nLook at Edge Functions, ${FUNCTION}, Logs in the Supabase dashboard.`);
}

async function main(folder) {
  const ref = projectRef();
  const remote = `--remote=${ref}`;
  const step = (text) => console.log(`- ${text}`);
  console.log(`Turning on sign-in codes for ${ref}. It takes a minute or two.`);

  step('Checking the database');
  const check = path.join(folder, 'check.sql');
  writeFileSync(check, `select to_regclass('public.sign_in_codes') is not null as "ready";`);
  if (/"ready":\s*true/.test(supabase(`db query ${remote} --read-only -o json --file "${check}"`))) {
    step('0028_sign_in_codes.sql has been run already');
  } else {
    step('Running supabase/migrations/0028_sign_in_codes.sql');
    supabase(`db query ${remote} --yes --file "${path.join(ROOT, 'supabase/migrations/0028_sign_in_codes.sql')}"`);
  }

  step(`Deploying ${FUNCTION}`);
  supabase(`functions deploy ${FUNCTION} ${remote} --no-verify-jwt --use-api --yes`);

  step('Trying a made-up code');
  await refusesNonsense(`https://${ref}.supabase.co/functions/v1/${FUNCTION}`);
  console.log('\nDone. A new home-screen copy now opens signed in.');
}

const folder = mkdtempSync(path.join(os.tmpdir(), 'sign-in-codes-'));
try {
  await main(folder);
} catch (error) {
  console.error(`\nStopped. ${error instanceof Stop ? error.message : error.stack}`);
  process.exitCode = 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}
