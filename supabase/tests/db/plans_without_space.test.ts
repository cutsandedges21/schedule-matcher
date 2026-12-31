// supabase/tests/db/plans_without_space.test.ts
//
// Migration 0033: a plan that is in no space. Who can make one, who can see it,
// what everyone on it is told, and that it goes with the account that made it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestDb, query, type TestDb, type TestUser } from './harness';
import { addMember, createSpace, daysFromNow, plusMinutes } from './fixtures';

let db: TestDb;
let maya: TestUser;
let theo: TestUser;
let ines: TestUser;
let stranger: TestUser;

async function befriend(a: TestUser, b: TestUser) {
  await db.admin(`insert into public.friendships (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [a.id, b.id]);
}

beforeAll(async () => {
  db = await createTestDb();
  maya = await db.createUser('maya');
  theo = await db.createUser('theo');
  ines = await db.createUser('ines');
  stranger = await db.createUser('stranger');
  await befriend(maya, theo);
  await befriend(ines, maya);
}, 120_000);
afterAll(() => db?.close());

interface Options {
  title?: string;
  startsAt?: string;
  repeatUntil?: string | null;
}
async function createPlan(who: TestUser, friends: (string | null)[], { title = 'Study session', startsAt = daysFromNow(3, 18), repeatUntil = null }: Options = {}) {
  const [row] = await query<{ id: string }>(
    db,
    who.id,
    `select public.create_plan($1, $2, $3, 'America/Toronto', $4, null, 'Library', null, $5) as id`,
    [title, startsAt, plusMinutes(startsAt, 60), friends, repeatUntil]
  );
  return row.id;
}
const seenBy = async (who: TestUser, id: string) => (await query(db, who.id, 'select id from public.space_events where id = $1', [id])).length === 1;
const answers = (id: string) =>
  db.admin<{ user_id: string; response: string }>('select user_id, response from public.event_attendees where event_id = $1 order by response', [id]);
const notices = (who: TestUser, id: string) =>
  db.admin<{ kind: string; title: string; body: string; link: string; space_id: string | null }>(
    'select kind, title, body, link, space_id from public.notifications where user_id = $1 and entity_id = $2 order by kind',
    [who.id, id]
  );

describe('making one', () => {
  it('is for you and the friends you picked, who are asked', async () => {
    const id = await createPlan(maya, [theo.id, theo.id, maya.id, null]);
    expect(await answers(id)).toEqual([
      { user_id: maya.id, response: 'going' },
      { user_id: theo.id, response: 'pending' },
    ]);
    const [asked] = await notices(theo, id);
    expect(asked).toMatchObject({ kind: 'event_invite', link: `/plans/${id}`, space_id: null });
    expect(asked.title).toMatch(/^Plan with @maya.*: Study session$/);
    expect(await notices(maya, id)).toEqual([]);
  });

  it('warns a friend who has something then', async () => {
    const startsAt = daysFromNow(5, 18);
    await createPlan(maya, [ines.id], { title: 'Coffee', startsAt });
    await db.admin(`update public.event_attendees set response = 'going' where user_id = $1`, [ines.id]);
    const id = await createPlan(maya, [ines.id], { title: 'Gym', startsAt });
    expect((await notices(ines, id))[0].body).toContain('overlaps your Coffee');
  });

  it('takes only friends, at least one, and only from someone signed in', async () => {
    await expect(createPlan(maya, [stranger.id])).rejects.toThrow(/only make a plan with friends/);
    await expect(createPlan(maya, [theo.id, stranger.id])).rejects.toThrow(/only make a plan with friends/);
    await expect(createPlan(maya, [])).rejects.toThrow(/at least one friend/);
    await expect(createPlan(maya, [maya.id])).rejects.toThrow(/at least one friend/);
    await expect(
      db.as(null, (sql) => sql(`select public.create_plan('x', now(), now() + interval '1 hour', 'UTC', array[$1]::uuid[])`, [theo.id]))
    ).rejects.toThrow(/permission denied/);
  });

  it('is the only way to make one', async () => {
    await expect(
      query(
        db,
        maya.id,
        `insert into public.space_events (space_id, title, starts_at, ends_at, timezone, organizer_id)
         values (null, 'Sneaky', now(), now() + interval '1 hour', 'UTC', $1)`,
        [maya.id]
      )
    ).rejects.toThrow(/permission denied|row-level security/);
  });

  it('stops at fifty in a day', async () => {
    const eager = await db.createUser('eager');
    await befriend(eager, theo);
    await db.admin(
      `insert into public.space_events (title, starts_at, ends_at, timezone, organizer_id)
       select 'Plan ' || n, now(), now() + interval '1 hour', 'UTC', $1 from generate_series(1, 50) n`,
      [eager.id]
    );
    await expect(createPlan(eager, [theo.id])).rejects.toThrow(/a lot of plans/);
  });
});

describe('who sees it', () => {
  it('is everyone on it and nobody else', async () => {
    const id = await createPlan(maya, [theo.id]);
    expect(await seenBy(maya, id)).toBe(true);
    expect(await seenBy(theo, id)).toBe(true);
    // Maya's friend too, and still not on this one.
    for (const other of [ines, stranger]) {
      expect(await seenBy(other, id)).toBe(false);
      expect(await query(db, other.id, 'select * from public.event_attendees where event_id = $1', [id])).toEqual([]);
    }
    expect(await query(db, theo.id, 'select * from public.event_attendees where event_id = $1', [id])).toHaveLength(2);
  });

  it('counts as busy in a space, without saying what it is', async () => {
    const spaceId = await createSpace(db, stranger, 'Lab group');
    await addMember(db, spaceId, stranger, theo);
    const id = await createPlan(maya, [theo.id], { title: 'Secret dinner', startsAt: daysFromNow(6, 18) });
    await query(db, theo.id, `update public.event_attendees set response = 'going' where event_id = $1 and user_id = $2`, [id, theo.id]);
    const [row] = await query<{ a: { members: { user_id: string; events: { title: string | null; event_id: string | null }[] }[] } }>(
      db,
      stranger.id,
      'select public.space_availability($1, $2, $3) as a',
      [spaceId, daysFromNow(6, 0), daysFromNow(7, 0)]
    );
    expect(row.a.members.find((m) => m.user_id === theo.id)!.events).toEqual([expect.objectContaining({ title: null, event_id: null })]);
  });
});

describe('afterwards', () => {
  it('lets everyone answer for themselves', async () => {
    const id = await createPlan(maya, [theo.id]);
    await query(db, theo.id, `update public.event_attendees set response = 'maybe' where event_id = $1`, [id]);
    expect(await answers(id)).toEqual([
      { user_id: maya.id, response: 'going' },
      { user_id: theo.id, response: 'maybe' },
    ]);
  });

  it('is changed and deleted by the one who made it, and the others are told', async () => {
    const id = await createPlan(maya, [theo.id]);
    await query(db, theo.id, `update public.space_events set title = 'Mine now' where id = $1`, [id]);
    await query(db, theo.id, 'delete from public.space_events where id = $1', [id]);
    expect(await seenBy(maya, id)).toBe(true);

    await query(db, maya.id, `update public.space_events set title = 'Study hall' where id = $1`, [id]);
    const changed = () => notices(theo, id).then((all) => all.find((n) => n.kind === 'event_changed'));
    expect(await changed()).toMatchObject({ title: 'Updated: Study hall', link: `/plans/${id}`, space_id: null });
    await query(db, maya.id, `update public.space_events set status = 'cancelled' where id = $1`, [id]);
    expect(await changed()).toMatchObject({ title: 'Cancelled: Study hall', link: `/plans/${id}` });
    await query(db, maya.id, `update public.space_events set status = 'confirmed' where id = $1`, [id]);
    await query(db, maya.id, 'delete from public.space_events where id = $1', [id]);
    expect(await seenBy(theo, id)).toBe(false);
    expect(await changed()).toMatchObject({ title: 'Cancelled: Study hall', link: '/calendar' });
  });

  it('is reminded of, also to somebody in no space at all', async () => {
    const startsAt = new Date(Date.now() + 3 * 3_600_000).toISOString();
    const id = await createPlan(maya, [ines.id], { title: 'Lunch', startsAt });
    await db.admin('select public.sync_all_reminders()');
    expect((await notices(ines, id)).find((n) => n.kind === 'event_reminder')).toMatchObject({ title: 'Starting soon: Lunch', link: `/plans/${id}` });
  });
});

describe('when an account is deleted', () => {
  it.each(['by the student', 'by us'])('its plans go and its answers too, %s', async (how) => {
    const leaving = await db.createUser('leaving');
    await befriend(leaving, theo);
    await befriend(leaving, maya);
    const own = await createPlan(leaving, [theo.id]);
    const other = await createPlan(maya, [leaving.id, theo.id]);

    if (how === 'by us') await db.admin('delete from auth.users where id = $1', [leaving.id]);
    else await query(db, leaving.id, 'select public.delete_account()');

    expect(await db.admin('select 1 from public.space_events where id = $1', [own])).toEqual([]);
    expect((await notices(theo, own)).find((n) => n.kind === 'event_changed')?.title).toBe('Cancelled: Study session');
    expect((await answers(other)).map((a) => a.user_id).sort()).toEqual([maya.id, theo.id].sort());
  });
});

it('leaves the events of a space the way they were', async () => {
  const spaceId = await createSpace(db, maya, 'Calc 2 crew');
  await addMember(db, spaceId, maya, theo);
  const startsAt = daysFromNow(2, 18);
  const [{ id }] = await query<{ id: string }>(db, theo.id, `select public.create_space_event($1, 'Review', $2, $3, 'America/Toronto') as id`, [
    spaceId,
    startsAt,
    plusMinutes(startsAt, 60),
  ]);
  expect(await seenBy(stranger, id)).toBe(false);
  // A manager, not the organizer.
  await query(db, maya.id, `update public.space_events set title = 'Review 2' where id = $1`, [id]);
  expect((await notices(theo, id)).find((n) => n.kind === 'event_changed')).toMatchObject({ link: `/spaces/${spaceId}/events/${id}`, space_id: spaceId });
  const verbs = await db.admin<{ verb: string }>('select verb from public.space_activity where space_id = $1 order by id', [spaceId]);
  expect(verbs.map((v) => v.verb)).toContain('event.updated');
});
