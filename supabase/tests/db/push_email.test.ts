// supabase/tests/db/push_email.test.ts
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { createSpace, spaceWith } from './fixtures';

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

  it('accept Apple, Mozilla and Windows', async () => {
    const user = await db.createUser('sub_ok');
    for (const endpoint of [
      'https://web.push.apple.com/abc',
      'https://updates.push.services.mozilla.com/wpush/v2/abc',
      'https://wns2-bl2p.notify.windows.com/w/?token=abc',
    ]) {
      await query(db, user.id, `select public.save_push_subscription($1, 'k', 'a')`, [endpoint]);
    }
    expect(await query(db, user.id, `select id from public.push_subscriptions`)).toHaveLength(3);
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
