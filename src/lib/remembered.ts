// src/lib/remembered.ts
//
// What each screen last showed, so opening it again draws at once and checks
// for changes behind it. In memory only: closing the app forgets it, and so
// does signing out or changing something it was about.
//
// Keys read `topic:what`. The topic is what a write forgets.

type Topic =
  | 'activity'
  | 'availability'
  | 'calendar'
  | 'classes'
  | 'coursework'
  | 'events'
  | 'friends'
  | 'links'
  | 'notices'
  | 'polls'
  | 'spaces'
  | 'sponsors'
  | 'tasks';

export type RememberedKey = `${Topic}:${string}`;

const kept = new Map<RememberedKey, unknown>();
/** The moment each topic last changed, so an answer asked for before that is not kept. */
const changedAt = new Map<string, number>();
let owner: string | null = null;
let clock = 0;

/** Nothing is kept for nobody, and nothing outlives the student it was loaded for. */
export function rememberFor(userId: string | null): void {
  if (userId === owner) return;
  owner = userId;
  clock += 1;
  changedAt.clear();
  changedAt.set('*', clock);
  kept.clear();
}

export function recall<T>(key: RememberedKey | undefined): T | undefined {
  return key === undefined ? undefined : (kept.get(key) as T | undefined);
}

/** Take this before asking the server, and hand it to `remember` with the answer. */
export function askedNow(): number {
  return clock;
}

export function remember(key: RememberedKey | undefined, value: unknown, asked = clock): void {
  if (key === undefined || owner === null) return;
  const topic = key.slice(0, key.indexOf(':'));
  if (Math.max(changedAt.get(topic) ?? 0, changedAt.get('*') ?? 0) > asked) return;
  kept.set(key, value);
}

export function forget(topics: readonly Topic[] | 'everything'): void {
  if (topics !== 'everything' && topics.length === 0) return;
  clock += 1;
  if (topics === 'everything') {
    changedAt.set('*', clock);
    kept.clear();
    return;
  }
  for (const topic of topics) {
    changedAt.set(topic, clock);
    for (const key of kept.keys()) if (key.startsWith(`${topic}:`)) kept.delete(key);
  }
}

const SPACE: readonly Topic[] = ['spaces', 'activity'];
const POLL: readonly Topic[] = ['polls', 'activity'];
const EVENT: readonly Topic[] = ['events', 'activity'];
const TASK: readonly Topic[] = ['tasks', 'activity'];
const NOTHING: readonly Topic[] = [];

/** What each table or database function changes. One that is missing here forgets everything. */
const CHANGES: Record<string, readonly Topic[]> = {
  // Only read, though they are sent the way a write is.
  my_spaces: NOTHING,
  public_spaces: NOTHING,
  my_space_invitations: NOTHING,
  preview_space_invite: NOTHING,
  friend_invite_photo: NOTHING,
  my_class_days: NOTHING,
  my_space_files: NOTHING,
  space_availability: NOTHING,
  get_poll_results: NOTHING,
  // Not on any screen.
  app_events: NOTHING,
  sponsor_events: NOTHING,
  client_errors: NOTHING,
  sync_my_reminders: NOTHING,
  save_push_subscription: NOTHING,
  create_sign_in_code: NOTHING,
  policy_acceptances: NOTHING,
  delete_push_subscription: NOTHING,
  report_space: NOTHING,

  profiles: ['calendar', 'availability', 'friends', 'spaces'],
  friendships: ['friends', 'classes'],
  accept_invite: ['friends', 'classes'],
  replace_schedule: ['classes', 'friends'],
  class_term_settings: ['calendar'],
  availability_preferences: ['availability'],
  availability_blocks: ['availability'],
  coursework: ['coursework'],
  schedule_checked: ['coursework'],
  show_coursework: ['coursework'],
  connect_coursework: ['coursework'],
  disconnect_coursework: ['coursework'],
  notifications: ['notices'],
  notification_preferences: ['notices'],

  spaces: SPACE,
  space_members: SPACE,
  space_invitations: SPACE,
  create_space: SPACE,
  create_space_invite: SPACE,
  revoke_space_invite: SPACE,
  join_public_space: SPACE,
  join_space_with_code: SPACE,
  set_space_visibility: SPACE,
  invite_to_space: SPACE,
  accept_space_invitation: SPACE,
  remove_space_member: SPACE,
  set_member_role: SPACE,
  transfer_space_ownership: SPACE,
  leave_space: SPACE,

  space_events: EVENT,
  event_attendees: EVENT,
  create_space_event: EVENT,
  create_plan: EVENT,
  create_poll: POLL,
  cast_vote: POLL,
  close_poll: POLL,
  polls: POLL,
  schedule_poll_option: ['polls', 'events', 'activity'],
  space_tasks: TASK,
  create_space_task: TASK,
  set_task_assignees: TASK,
  space_resources: ['links', 'activity'],
};

/** What a request to the database changes. Null when it only reads, or is not for the database. */
export function changedBy(url: string, method: string): readonly Topic[] | 'everything' | null {
  if (method === 'GET' || method === 'HEAD') return null;
  const name = /\/rest\/v1\/(?:rpc\/)?([^/?#]+)/.exec(url)?.[1];
  if (!name) return null;
  return Object.hasOwn(CHANGES, name) ? CHANGES[name] : 'everything';
}

/**
 * The database client's `fetch`. Every write goes through here, so no screen
 * has to know which other screens it just put out of date.
 */
export const fetchAndForget: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
  const changed = changedBy(url, method.toUpperCase());
  try {
    return await fetch(input, init);
  } finally {
    // Failed too: a dropped connection does not say whether the change arrived.
    if (changed) forget(changed);
  }
};
