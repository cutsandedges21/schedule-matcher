// supabase/tests/db/push_email.test.ts
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { createSpace, spaceWith } from './fixtures';

const sqlFile = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
/** db.admin takes one statement, so a whole file goes in as one. */
const runFile = (sql: string) => db.admin(`do $file$ begin execute '${sql.replace(/'/g, "''")}'; end $file$`);

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
}, 60_000);
afterAll(() => db.close());
beforeEach(() => db.admin(`update public.notifications set sent_at = coalesce(sent_at, now())`));

interface Claimed extends Record<string, unknown> {
  user_id: string;
  kind: string;
  title: string;
  want_email: boolean;
  email: string;
  subscriptions: { endpoint: string }[];
}
const claim = () => db.admin<Claimed>(`select * from public.claim_notifications(100)`);
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/';
const subscribe = (user: TestUser, id: string) =>
  query(db, user.id, `select public.save_push_subscription($1, 'key', 'auth')`, [ENDPOINT + id]);

async function invited(prefix: string) {
  const owner = await db.createUser(`${prefix}_o`);
  const friend = await db.createUser(`${prefix}_f`);
  const spaceId = await createSpace(db, owner);
  const invite = () => query(db, owner.id, `select public.invite_to_space($1, $2)`, [spaceId, friend.username]);
  await invite();
  return { owner, friend, spaceId, invite };
}

describe('claiming', () => {
  it('hands an invite over once, with where to send it', async () => {
    const { friend } = await invited('cl');
    await subscribe(friend, 'cl');
    const [row, ...rest] = await claim();
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ user_id: friend.id, kind: 'space_invite', want_email: true, email: `${friend.username}@example.test` });
    expect(row.subscriptions).toEqual([{ endpoint: `${ENDPOINT}cl`, p256dh: 'key', auth: 'auth' }]);
    expect(await claim()).toEqual([]);
  });

  it('sends a refreshed notice again', async () => {
    const { invite } = await invited('rf');
    expect(await claim()).toHaveLength(1);
    await invite();
    expect(await claim()).toHaveLength(1);
  });

  it('does not resend because someone read it, and skips what was read first', async () => {
    const { friend } = await invited('rd');
    await query(db, friend.id, `update public.notifications set read_at = now() where user_id = $1`, [friend.id]);
    expect(await claim()).toEqual([]);
  });

  it('honours the push and email switches', async () => {
    const { friend } = await invited('sw');
    await subscribe(friend, 'sw');
    await query(db, friend.id, `insert into public.notification_preferences (user_id, push, email) values ($1, false, false)`, [friend.id]);
    expect(await claim()).toEqual([expect.objectContaining({ want_email: false, subscriptions: [] })]);
  });

  it('is closed to students', async () => {
    const user = await db.createUser('cl_no');
    await expect(query(db, user.id, `select * from public.claim_notifications(10)`)).rejects.toThrow(/permission denied/);
    await expect(query(db, user.id, `select public.sync_all_reminders()`)).rejects.toThrow(/permission denied/);
    await expect(query(db, null, `select * from public.claim_notifications(10)`)).rejects.toThrow(/permission denied/);
  });
});

describe('subscriptions', () => {
  it('move to whoever signed in on that device last', async () => {
    const first = await db.createUser('sub_a');
    const second = await db.createUser('sub_b');
    await subscribe(first, 'shared');
    await subscribe(second, 'shared');
    const rows = await db.admin<{ user_id: string }>(`select user_id from public.push_subscriptions where endpoint = $1`, [`${ENDPOINT}shared`]);
    expect(rows).toEqual([{ user_id: second.id }]);
    await query(db, first.id, `select public.delete_push_subscription($1)`, [`${ENDPOINT}shared`]);
    expect(await query(db, second.id, `select id from public.push_subscriptions`)).toHaveLength(1);
    expect(await query(db, first.id, `select id from public.push_subscriptions`)).toHaveLength(0);
  });

  it.each(['http://fcm.googleapis.com/x', 'https://evil.example/x', 'https://fcm.googleapis.com.evil.example/x', 'https://169.254.169.254/latest'])(
    'refuse %s',
    async (endpoint) => {
      const user = await db.createUser('sub_bad');
      await expect(query(db, user.id, `select public.save_push_subscription($1, 'k', 'a')`, [endpoint])).rejects.toThrow(/push_subscriptions_endpoint/);
    }
  );

  it('accept Apple, Google’s second address, Mozilla and Windows', async () => {
    const user = await db.createUser('sub_ok');
    for (const endpoint of [
      'https://web.push.apple.com/abc',
      'https://jmt17.google.com/fcm/send/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://wns2-bl2p.notify.windows.com/w/?token=abc',
    ]) {
      await query(db, user.id, `select public.save_push_subscription($1, 'k', 'a')`, [endpoint]);
    }
    expect(await query(db, user.id, `select id from public.push_subscriptions`)).toHaveLength(4);
  });
});

describe('sync_all_reminders', () => {
  it('writes reminders without anyone opening the app, once', async () => {
    const { spaceId, owner, members } = await spaceWith(db, 1, 'all');
    await query(
      db, owner.id,
      `select public.create_space_event($1, 'Review', now() + interval '3 hours', now() + interval '4 hours', 'America/Toronto')`,
      [spaceId]
    );
    await db.admin(`select public.sync_all_reminders()`);
    await db.admin(`select public.sync_all_reminders()`);
    const rows = await db.admin(`select user_id from public.notifications where kind = 'event_reminder' and space_id = $1`, [spaceId]);
    expect(rows).toHaveLength(2);
    expect(rows).toEqual(expect.arrayContaining([{ user_id: owner.id }, { user_id: members[0].id }]));
  });
});

describe('friends', () => {
  const ask = (from: TestUser, to: TestUser) =>
    query(db, from.id, `insert into public.friendships (requester_id, addressee_id, status) values ($1, $2, 'pending')`, [from.id, to.id]);
  const accept = (by: TestUser) =>
    query(db, by.id, `update public.friendships set status = 'accepted', responded_at = now() where addressee_id = $1`, [by.id]);
  const drop = (by: TestUser) => query(db, by.id, `delete from public.friendships where $1 in (requester_id, addressee_id)`, [by.id]);
  const inbox = (user: TestUser) =>
    query<{ kind: string; unread: boolean }>(
      db, user.id,
      `select kind, read_at is null as unread from public.notifications where user_id = $1 and dismissed_at is null order by created_at, kind`,
      [user.id]
    );
  async function pair(prefix: string) {
    return [await db.createUser(`${prefix}_a`), await db.createUser(`${prefix}_b`)] as const;
  }

  it('a request reaches the phone of the student who was asked, and nobody else', async () => {
    const [ana, bo] = await pair('fr');
    await subscribe(bo, 'fr');
    await ask(ana, bo);
    expect(await claim()).toEqual([
      expect.objectContaining({
        user_id: bo.id, kind: 'friend_request', title: `@${ana.username} wants to be friends`, link: '/friends',
        subscriptions: [expect.objectContaining({ endpoint: `${ENDPOINT}fr` })],
      }),
    ]);
  });

  it('accepting tells the student who asked, and settles the request', async () => {
    const [ana, bo] = await pair('fa');
    await ask(ana, bo);
    await accept(bo);
    expect(await claim()).toEqual([
      expect.objectContaining({ user_id: ana.id, kind: 'friend_accepted', title: `You and @${bo.username} are now friends`, link: `/compare/${bo.username}` }),
    ]);
    expect(await inbox(bo)).toEqual([{ kind: 'friend_request', unread: false }]);
  });

  it('opening an invite link tells its owner', async () => {
    const [ana, bo] = await pair('fl');
    await query(db, bo.id, `select public.accept_invite($1)`, [ana.username]);
    expect(await claim()).toEqual([expect.objectContaining({ user_id: ana.id, kind: 'friend_accepted' })]);
    expect(await inbox(bo)).toEqual([]);
  });

  it('a request taken back leaves the inbox, and asking again the same day does not buzz twice', async () => {
    const [ana, bo] = await pair('fb');
    await ask(ana, bo);
    expect(await claim()).toHaveLength(1);
    await drop(ana);
    expect(await inbox(bo)).toEqual([]);
    await ask(ana, bo);
    expect(await inbox(bo)).toEqual([{ kind: 'friend_request', unread: true }]);
    expect(await claim()).toEqual([]);

    await drop(bo);
    await db.admin(`update public.notifications set created_at = now() - interval '25 hours', sent_at = now() where user_id = $1`, [bo.id]);
    await ask(ana, bo);
    expect(await claim()).toHaveLength(1);
  });

  it('follows the invitations switch', async () => {
    const [ana, bo] = await pair('fs');
    await query(db, bo.id, `insert into public.notification_preferences (user_id, invites) values ($1, false)`, [bo.id]);
    await ask(ana, bo);
    expect(await inbox(bo)).toEqual([]);
  });

  it('says nothing about the official account', async () => {
    const [ana, bo] = await pair('fo');
    await db.admin(`update public.profiles set pinned = true where id = $1`, [ana.id]);
    await query(db, bo.id, `select public.accept_invite($1)`, [ana.username]);
    expect(await claim()).toEqual([]);
  });

  it('does not stand in the way of deleting an account', async () => {
    const [ana, bo] = await pair('fd');
    await ask(ana, bo);
    await db.admin(`delete from auth.users where id = $1`, [ana.id]);
    expect(await inbox(bo)).toEqual([]);
  });

  it('is safe to install twice', async () => {
    await runFile(sqlFile('migrations/0026_friend_notifications.sql'));
    const [ana, bo] = await pair('ft');
    await ask(ana, bo);
    expect(await claim()).toHaveLength(1);
  });
});

// Supabase's vault, pg_cron and pg_net are not in PGlite, so these stand in.
describe('setup/notifications_cron.sql', () => {
  const setup = (secret: string) =>
    runFile(sqlFile('setup/notifications_cron.sql').replace(/create extension[^;]+;/g, '').replace('YOUR-CRON-SECRET', secret));

  it('can be run again with a new secret', async () => {
    for (const statement of [
      `create schema vault`, `create schema cron`, `create schema net`,
      `create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text)`,
      `create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets`,
      `create function vault.create_secret(s text, n text) returns uuid language sql as $$ insert into vault.secrets (secret, name) values (s, n) returning id $$`,
      `create function vault.update_secret(i uuid, s text) returns void language sql as $$ update vault.secrets set secret = s where id = i $$`,
      `create table cron.job (jobname text primary key, schedule text, command text)`,
      `create function cron.schedule(n text, s text, c text) returns void language sql as $$
         insert into cron.job values (n, s, c) on conflict (jobname) do update set schedule = s, command = c $$`,
      `create table net.calls (url text, headers jsonb)`,
      `create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns void language sql as $$
         insert into net.calls values (url, headers) $$`,
    ]) await db.admin(statement);

    await setup('first');
    await setup('second');
    const jobs = await db.admin<{ jobname: string; command: string }>(`select jobname, command from cron.job order by jobname`);
    expect(jobs.map((job) => job.jobname)).toEqual(['deliver-notifications', 'sync-all-reminders']);

    await db.admin(jobs[0].command);
    expect(await db.admin(`select * from net.calls`)).toEqual([]);
    await invited('cr');
    await db.admin(jobs[0].command);
    expect(await db.admin(`select headers ->> 'x-cron-secret' as secret from net.calls`)).toEqual([{ secret: 'second' }]);
  });
});
