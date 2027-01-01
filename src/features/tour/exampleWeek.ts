// src/features/tour/exampleWeek.ts
//
// The week the tutorial shows: a student with classes, a few friends and one
// busy space. Rows as the database sends them, so the real screens draw them
// and nothing here has to look like a screen.
import { colorForClass } from '@/domain/color';
import type { CourseworkRow } from '@/domain/coursework';
import type { ClassRow, ProfileRow } from '@/domain/mappers';
import type {
  ActivityRow,
  MySpaceRow,
  NotificationPreferencesRow,
  NotificationRow,
  PendingInviteeRow,
  PublicSpaceRow,
  SpaceInviteRow,
  SpaceMemberRow,
} from '@/domain/spaceMappers';
import type { AvailabilityMemberJson, EventRow, PollResultsJson, PollRow, ResourceRow, TaskRow } from '@/domain/planMappers';
import type { SponsorRow } from '@/domain/sponsors';
import { monthDays, monthOf } from '@/domain/month';
import { PICKABLE_SCHOOLS } from '@/domain/schools';
import { termForDate } from '@/domain/terms';
import { addDays, isoWeekday, parseDateKey, startOfWeek, todayIn, zonedToEpoch, type DateKey } from '@/domain/zonedTime';

const id = (group: number, n: number) => `7e000000-0000-4000-8${String(group).padStart(3, '0')}-${String(n).padStart(12, '0')}`;

export const FRIENDS = { maya: id(1, 1), theo: id(1, 2), ines: id(1, 3), kenji: id(1, 4), sam: id(1, 5) };
export const SPACES = { calc: id(2, 1), volleyball: id(2, 2), flat: id(2, 3), chess: id(2, 4), hall: id(2, 5) };
export const EVENTS = { review: id(3, 1), practice: id(3, 2), game: id(3, 3), groceries: id(3, 4) };
export const POLL = id(4, 1);
const CLOSED_POLL = id(4, 2);

const toDateKey = (local: Date): DateKey => local.toLocaleDateString('sv-SE');

/** Eleven in the morning: one class done, one to come, friends in and out of theirs. */
const NOW_MINUTE = 11 * 60;

/** The next Tuesday, never today: a day with something in every part of Home. */
export function exampleDay(realNow: number, zone: string): { date: DateKey; now: number } {
  const today = todayIn(zone, realNow);
  const tuesday = addDays(startOfWeek(today), 1);
  const date = isoWeekday(today) < 2 ? tuesday : addDays(tuesday, 7);
  return { date, now: zonedToEpoch(date, NOW_MINUTE, zone) };
}

const at = (hour: number, minute = 0) => hour * 60 + minute;

type Klass = [name: string, days: number[], start: number, end: number, room: string, teacher: string];

const CALCULUS: Klass = ['Calculus 2', [2, 4], at(9), at(10, 30), 'D-201', 'A. Rahman'];

const MY_CLASSES: Klass[] = [
  CALCULUS,
  ['English', [2], at(12, 30), at(14), 'B-312', 'L. Costa'],
  ['Physics', [1, 3], at(10), at(12), 'N-104', 'J. Beaulieu'],
  ['Psychology', [3, 5], at(13), at(14, 30), 'A-411', 'S. Whitman'],
  ['Statistics', [4], at(13), at(15), 'N-220', 'M. Osei'],
  ['Phys Ed', [5], at(10), at(12), 'Gym 2', 'R. Dunn'],
];

const THEIR_CLASSES: Record<string, Klass[]> = {
  [FRIENDS.maya]: [
    CALCULUS,
    ['Biology', [2], at(13), at(14, 30), 'N-310', 'P. Haddad'],
    ['History', [1, 3], at(8, 30), at(10), 'C-115', 'E. Morin'],
    ['French', [5], at(9), at(11, 30), 'B-204', 'C. Gagnon'],
  ],
  [FRIENDS.theo]: [
    ['Economics', [2], at(10), at(12), '4F.2', 'D. Singh'],
    ['Programming', [1, 4], at(13), at(15), '7B.16', 'K. Lam'],
    ['Philosophy', [3], at(11), at(13), '3C.9', 'T. Novak'],
  ],
  [FRIENDS.ines]: [
    ['Drawing', [1, 3], at(13), at(16), 'E-018', 'F. Roy'],
    ['Sociology', [2, 5], at(14, 30), at(16), 'A-203', 'H. Clarke'],
    ['Statistics', [4], at(13), at(15), 'N-220', 'M. Osei'],
  ],
};

function classRows(userId: string, classes: Klass[], group: number): ClassRow[] {
  return classes.map(([name, days, start, end, room, teacher], i) => ({
    id: id(group, i + 1),
    user_id: userId,
    name,
    instructor: teacher,
    room,
    course_code: null,
    section: null,
    days,
    start_minute: start,
    end_minute: end,
    color: colorForClass(name),
    sort_order: i,
  }));
}

function person(userId: string, username: string, name: string, school: string | null, banner: string | null): ProfileRow {
  return {
    id: userId,
    username,
    display_name: name,
    avatar_url: null,
    invite_code: username,
    school,
    banner,
    shiny_username: false,
    pinned: false,
  };
}

/** A made-up cafe, drawn here so that nothing is fetched for it. */
const CAFE_LOGO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#F3E3C8"/><path d="M26 38h36v16a18 18 0 0 1-36 0z" fill="#5B3A29"/><path d="M62 42h6a7 7 0 0 1 0 14h-7" fill="none" stroke="#5B3A29" stroke-width="5"/><path d="M36 30c0-5 5-5 5-10M48 30c0-5 5-5 5-10" fill="none" stroke="#5B3A29" stroke-width="4" stroke-linecap="round"/></svg>'
)}`;

export interface FriendshipRow {
  id: string;
  status: 'accepted' | 'pending';
  requester_id: string;
  addressee_id: string;
  created_at: string;
  requester: ProfileRow;
  addressee: ProfileRow;
}

/** A row that lists somebody in a space. `space_id` is what the space's own screens ask by. */
export type ExampleMemberRow = SpaceMemberRow & { space_id: string };

export interface ExampleWeek {
  now: number;
  date: DateKey;
  zone: string;
  viewerId: string;
  profiles: ProfileRow[];
  friendships: FriendshipRow[];
  classes: ClassRow[];
  spaces: MySpaceRow[];
  publicSpaces: PublicSpaceRow[];
  members: ExampleMemberRow[];
  invites: (SpaceInviteRow & { space_id: string })[];
  invitees: (PendingInviteeRow & { space_id: string })[];
  events: EventRow[];
  tasks: TaskRow[];
  polls: (PollRow & { space: { name: string } })[];
  votedPolls: string[];
  results: Record<string, PollResultsJson>;
  links: ResourceRow[];
  activity: ActivityRow[];
  notifications: NotificationRow[];
  notificationPreferences: NotificationPreferencesRow & { email: boolean };
  preferences: { earliest_minute: number; latest_minute: number; avoid_weekends: boolean };
  blocks: { id: string; kind: string; label: string; starts_at: string; ends_at: string }[];
  availability: AvailabilityMemberJson[];
  terms: { school: string; name: string; first_day: DateKey; last_day: DateKey; break_until: null }[];
  daysOff: { day: DateKey; weekday: number | null; reason: string }[];
  sponsors: SponsorRow[];
  /** Whether the student watching has Omnivox in their own app. Without it, the example has no sign of it either. */
  omnivox: boolean;
  /** Whether the student in the example has logged in to it. Not yet at the stops about logging in (Tour.tsx). */
  loggedIn: boolean;
  /** Empty for a student whose college the app has no dates for: theirs will be too. */
  collegeDates: { title: string; note: string | null; first_day: DateKey; last_day: DateKey; exams: boolean }[];
  coursework: CourseworkRow[];
  courseworkSync: { enabled: boolean; status: string; last_ok_at: string | null; hidden: string[]; schedule: null; schedule_new: boolean };
}

/** `viewer` is whoever is watching: their own name and face stay theirs. */
export function exampleWeek(viewer: ProfileRow, realNow: number, zone: string, omnivox = false): ExampleWeek {
  const { date, now } = exampleDay(realNow, zone);
  const me = viewer.id;
  const monthEnd = monthDays(monthOf(date)).at(-1)!;
  const on = (days: number, minute: number) => new Date(zonedToEpoch(addDays(date, days), minute, zone)).toISOString();
  const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

  const maya = person(FRIENDS.maya, 'maya_k', 'Maya', 'vanier', 'blue');
  const theo = person(FRIENDS.theo, 'theo_b', 'Theo', 'dawson', null);
  const ines = person(FRIENDS.ines, 'ines_z', 'Ines', 'vanier', null);
  const kenji = person(FRIENDS.kenji, 'kenji_o', 'Kenji', 'dawson', null);
  const sam = person(FRIENDS.sam, 'sam_w', 'Sam', 'vanier', null);
  const profiles = [maya, theo, ines, kenji, sam];

  const friends = (other: ProfileRow, n: number, status: 'accepted' | 'pending' = 'accepted'): FriendshipRow => ({
    id: id(5, n),
    status,
    requester_id: other.id,
    addressee_id: me,
    created_at: ago(24 * n),
    requester: other,
    addressee: viewer,
  });

  const classes = [
    ...classRows(me, MY_CLASSES, 10),
    ...Object.entries(THEIR_CLASSES).flatMap(([userId, list], i) => classRows(userId, list, 11 + i)),
  ];

  const space = (
    spaceId: string,
    name: string,
    kind: string,
    description: string,
    more: Partial<MySpaceRow>
  ): MySpaceRow => ({
    id: spaceId,
    name,
    description,
    kind,
    members_can_invite: true,
    visibility: 'private',
    school: null,
    created_at: ago(24 * 30),
    updated_at: ago(24 * 2),
    role: 'member',
    share_level: 'busy',
    pinned: false,
    joined_at: ago(24 * 30),
    member_count: 4,
    ...more,
  });

  const member = (spaceId: string, profile: ProfileRow, role: string, shareLevel: string, days: number): ExampleMemberRow => ({
    space_id: spaceId,
    user_id: profile.id,
    role,
    share_level: shareLevel,
    pinned: false,
    joined_at: ago(24 * days),
    profile,
  });
  const members = [
    member(SPACES.calc, viewer, 'owner', 'details', 30),
    member(SPACES.calc, maya, 'admin', 'details', 30),
    member(SPACES.calc, theo, 'member', 'busy', 21),
    member(SPACES.calc, ines, 'member', 'hidden', 14),
    member(SPACES.flat, viewer, 'member', 'busy', 60),
    member(SPACES.flat, ines, 'owner', 'busy', 60),
    member(SPACES.flat, kenji, 'member', 'busy', 60),
  ];

  const event = (eventId: string, spaceId: string, spaceName: string, title: string, more: Partial<EventRow>): EventRow => ({
    id: eventId,
    space_id: spaceId,
    title,
    description: null,
    location: null,
    meeting_url: null,
    starts_at: on(0, at(15)),
    ends_at: on(0, at(16, 30)),
    timezone: zone,
    repeat_weekly_until: null,
    status: 'confirmed',
    organizer_id: FRIENDS.maya,
    poll_id: null,
    created_at: ago(48),
    updated_at: ago(48),
    event_attendees: [],
    space: { name: spaceName },
    ...more,
  });
  const answer = (userId: string, response: string) => ({
    user_id: userId,
    response,
    responded_at: response === 'pending' ? null : ago(12),
  });

  const task = (n: number, title: string, more: Partial<TaskRow>): TaskRow => ({
    id: id(6, n),
    space_id: SPACES.calc,
    parent_id: null,
    is_assignment: false,
    title,
    description: null,
    status: 'todo',
    priority: 'normal',
    due_at: null,
    event_id: null,
    link_url: null,
    created_by: FRIENDS.maya,
    created_at: ago(72 - n),
    updated_at: ago(72 - n),
    completed_at: null,
    completed_by: null,
    task_assignees: [],
    space: { name: 'Calc 2 crew' },
    ...more,
  });
  const done = (userId: string) => ({ status: 'done', completed_at: ago(20), completed_by: userId });

  const option = (n: number, label: string) => ({ id: id(7, n), label, starts_at: null, ends_at: null, position: n });
  const poll = (pollId: string, question: string, options: ReturnType<typeof option>[], more: Partial<PollRow>) => ({
    id: pollId,
    space_id: SPACES.calc,
    question,
    description: null,
    kind: 'general',
    allow_multiple: false,
    anonymous: false,
    results_visibility: 'always',
    deadline: null,
    duration_minutes: null,
    timezone: zone,
    closed_at: null,
    event_id: null,
    created_by: FRIENDS.maya,
    created_at: ago(18),
    poll_options: options,
    space: { name: 'Calc 2 crew' },
    ...more,
  });

  const link = (n: number, title: string, category: string, description: string, by: string): ResourceRow => ({
    id: id(8, n),
    space_id: SPACES.calc,
    title,
    description,
    url: `https://example.com/${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    file_path: null,
    file_name: null,
    file_size: null,
    category,
    created_by: by,
    created_at: ago(24 * n),
  });

  const did = (n: number, by: ProfileRow, verb: string, summary: string, hours: number): ActivityRow => ({
    id: n,
    space_id: SPACES.calc,
    actor_id: by.id,
    verb,
    entity_type: null,
    entity_id: null,
    summary,
    created_at: ago(hours),
    actor: { username: by.username },
  });

  const notice = (n: number, kind: string, title: string, body: string | null, link: string, hours: number, read = false): NotificationRow => ({
    id: id(9, n),
    space_id: SPACES.calc,
    kind,
    title,
    body,
    link,
    read_at: read ? ago(hours - 1) : null,
    created_at: ago(hours),
  });

  const availability = members
    .filter((m) => m.space_id === SPACES.calc)
    .map((m): AvailabilityMemberJson => ({
      user_id: m.user_id,
      share_level: m.share_level,
      timezone: zone,
      has_schedule: true,
      preferences: { earliest_minute: at(8), latest_minute: at(21), avoid_weekends: true },
      classes: classes
        .filter((c) => c.user_id === m.user_id)
        .map((c) => ({ days: c.days, start_minute: c.start_minute, end_minute: c.end_minute, name: c.name })),
      blocks: [],
      events: [],
      class_days: [],
    }));

  const due = (n: number, kind: CourseworkRow['kind'], title: string, course: string | null, days: number, minute?: number): CourseworkRow => ({
    id: id(24, n),
    kind,
    title,
    course_name: course,
    course_code: null,
    section: null,
    due_at: on(days, minute ?? 0),
    all_day: minute === undefined,
    done_at: null,
  });

  const monday = startOfWeek(date);
  const readingWeek = addDays(monday, 28);
  const { label, startsAt, endsAt } = termForDate(new Date(parseDateKey(date).year, parseDateKey(date).month - 1, parseDateKey(date).day));
  // About where a college puts them, and never leaving the example out.
  const first = startOfWeek(addDays(toDateKey(startsAt), 20));
  const last = addDays(toDateKey(endsAt), -10);
  const term = {
    name: label,
    first_day: first < monday ? first : monday,
    last_day: last > addDays(monday, 46) ? last : addDays(monday, 46),
    break_until: null,
  };

  return {
    now,
    date,
    zone,
    viewerId: me,
    profiles: [viewer, ...profiles],
    friendships: [friends(maya, 1), friends(theo, 2), friends(ines, 3), friends(kenji, 4), friends(sam, 5, 'pending')],
    classes,

    spaces: [
      space(SPACES.calc, 'Calc 2 crew', 'study', 'Problem sets, and the final.', {
        role: 'owner',
        share_level: 'details',
        pinned: true,
      }),
      space(SPACES.volleyball, 'Volleyball Fridays', 'club', 'Friendly games, all levels.', {
        visibility: 'public',
        member_count: 14,
      }),
      space(SPACES.flat, 'Apartment 12', 'roommates', 'Rent, chores and groceries.', { member_count: 3 }),
    ],
    publicSpaces: [
      {
        id: SPACES.chess,
        name: 'Chess at lunch',
        description: 'Boards are in the cafeteria. Beginners welcome.',
        kind: 'club',
        school: null,
        member_count: 9,
        next_start: on(1, at(12, 15)),
        free: true,
        joined: false,
      },
      {
        id: SPACES.hall,
        name: 'Quiet study hall',
        description: 'Phones away, snacks allowed.',
        kind: 'study',
        school: null,
        member_count: 23,
        next_start: on(2, at(16)),
        free: true,
        joined: false,
      },
      {
        id: SPACES.volleyball,
        name: 'Volleyball Fridays',
        description: 'Friendly games, all levels.',
        kind: 'club',
        school: null,
        member_count: 14,
        next_start: on(3, at(16)),
        free: true,
        joined: true,
      },
    ],
    members,
    invites: [
      {
        id: id(20, 1),
        space_id: SPACES.calc,
        code: 'example-link',
        created_by: me,
        created_at: ago(30),
        expires_at: on(6, at(12)),
        max_uses: null,
        use_count: 2,
        revoked_at: null,
      },
    ],
    invitees: [{ id: id(21, 1), space_id: SPACES.calc, created_at: ago(5), invited_by: me, invitee: kenji }],

    events: [
      event(EVENTS.review, SPACES.calc, 'Calc 2 crew', 'Review for the quiz', {
        location: 'Library, 3rd floor',
        event_attendees: [answer(me, 'going'), answer(FRIENDS.maya, 'going'), answer(FRIENDS.theo, 'going'), answer(FRIENDS.ines, 'pending')],
      }),
      event(EVENTS.practice, SPACES.calc, 'Calc 2 crew', 'Practice problems', {
        starts_at: on(2, at(15, 30)),
        ends_at: on(2, at(17)),
        location: 'Room D-201',
        description: 'Bring the problems you got stuck on.',
        organizer_id: FRIENDS.theo,
        event_attendees: [answer(me, 'pending'), answer(FRIENDS.maya, 'going'), answer(FRIENDS.theo, 'going'), answer(FRIENDS.ines, 'maybe')],
      }),
      event(EVENTS.game, SPACES.volleyball, 'Volleyball Fridays', 'Volleyball', {
        starts_at: on(3, at(16)),
        ends_at: on(3, at(18)),
        location: 'Gym 1',
        repeat_weekly_until: addDays(date, 60),
        organizer_id: null,
        event_attendees: [answer(me, 'going')],
      }),
      event(EVENTS.groceries, SPACES.flat, 'Apartment 12', 'Groceries', {
        starts_at: on(4, at(11)),
        ends_at: on(4, at(12)),
        organizer_id: FRIENDS.ines,
        event_attendees: [answer(me, 'going'), answer(FRIENDS.ines, 'going')],
      }),
    ],

    tasks: [
      task(1, 'Solve problems 1 to 10', { due_at: on(1, at(17)), priority: 'high', task_assignees: [{ user_id: me }] }),
      task(2, 'Print the formula sheet', { due_at: on(-1, at(17)), task_assignees: [{ user_id: FRIENDS.theo }] }),
      task(3, 'Integration lab', { is_assignment: true, due_at: on(9, at(23, 59)), created_by: me }),
      task(4, 'Write the intro', { parent_id: id(6, 3), due_at: on(7, at(20)), task_assignees: [{ user_id: me }] }),
      task(5, 'Make the graphs', { parent_id: id(6, 3), task_assignees: [{ user_id: FRIENDS.maya }], ...done(FRIENDS.maya) }),
      task(6, 'Check the sources', { parent_id: id(6, 3), due_at: on(8, at(20)), task_assignees: [{ user_id: FRIENDS.ines }] }),
      task(7, 'Book the study room', { task_assignees: [{ user_id: FRIENDS.maya }], ...done(FRIENDS.maya) }),
    ],

    polls: [
      poll(POLL, 'Where do we study Thursday?', [option(1, 'Library'), option(2, 'Room D-201'), option(3, 'The cafe across the street')], {
        deadline: on(1, at(20)),
      }),
      poll(CLOSED_POLL, 'Which chapter first?', [option(4, 'Integrals'), option(5, 'Series')], {
        created_by: FRIENDS.theo,
        created_at: ago(24 * 6),
        closed_at: ago(24 * 4),
      }),
    ],
    votedPolls: [CLOSED_POLL],
    results: {
      [POLL]: {
        visible: true,
        open: true,
        voter_count: 3,
        my_votes: [],
        voters: [FRIENDS.maya, FRIENDS.theo, FRIENDS.ines],
        options: [
          { id: id(7, 1), votes: 2, voters: [FRIENDS.maya, FRIENDS.ines] },
          { id: id(7, 2), votes: 0, voters: [] },
          { id: id(7, 3), votes: 1, voters: [FRIENDS.theo] },
        ],
      },
      [CLOSED_POLL]: {
        visible: true,
        open: false,
        voter_count: 4,
        my_votes: [id(7, 4)],
        voters: [me, FRIENDS.maya, FRIENDS.theo, FRIENDS.ines],
        options: [
          { id: id(7, 4), votes: 3, voters: [me, FRIENDS.maya, FRIENDS.ines] },
          { id: id(7, 5), votes: 1, voters: [FRIENDS.theo] },
        ],
      },
    },

    links: [
      {
        ...link(1, 'Chapter 7 notes', 'study', 'Clean copy, with the examples from class.', FRIENDS.maya),
        url: null,
        file_path: `${SPACES.calc}/chapter-7-notes.pdf`,
        file_name: 'Chapter 7 notes.pdf',
        file_size: 1_258_291,
      },
      link(2, 'Past quizzes', 'document', '2023 to 2025, answers at the end.', me),
      link(3, 'Course outline', 'course', 'Due dates and how it is graded.', FRIENDS.theo),
    ],

    activity: [
      did(1, maya, 'poll.created', 'asked "Where do we study Thursday?"', 18),
      did(2, maya, 'task.completed', 'completed "Make the graphs"', 20),
      did(3, theo, 'event.created', 'scheduled "Practice problems"', 26),
      did(4, maya, 'resource.added', 'shared "Chapter 7 notes"', 28),
    ],

    notifications: [
      notice(1, 'poll_open', 'New poll: Where do we study Thursday?', null, `/spaces/${SPACES.calc}/polls/${POLL}`, 18),
      notice(2, 'event_invite', 'New event: Practice problems', 'Thursday, 3:30 PM', `/spaces/${SPACES.calc}/events/${EVENTS.practice}`, 26),
      notice(3, 'task_assigned', 'New task: Solve problems 1 to 10', 'Due tomorrow, 5:00 PM', `/spaces/${SPACES.calc}/tasks`, 30, true),
      { ...notice(4, 'friend_accepted', '@ines_z is now your friend', null, '/friends', 72, true), space_id: null },
    ],
    notificationPreferences: {
      invites: true,
      space_updates: true,
      tasks: true,
      deadlines: true,
      events: true,
      polls: true,
      email: true,
    },

    preferences: { earliest_minute: at(9), latest_minute: at(20), avoid_weekends: true },
    blocks: [{ id: id(22, 1), kind: 'busy', label: 'Dentist', starts_at: on(1, at(15)), ends_at: on(1, at(16)) }],
    availability,

    terms: [
      { school: 'vanier', ...term },
      { school: 'dawson', ...term },
    ],
    daysOff: [
      { day: addDays(monday, 7), weekday: null, reason: 'Day off' },
      ...Array.from({ length: 5 }, (_, i) => ({ day: addDays(readingWeek, i), weekday: null, reason: 'Reading week' })),
    ],

    // The last day of the month is always still to come, and in the month the calendar opens on.
    collegeDates: PICKABLE_SCHOOLS.some((s) => s.id === viewer.school)
      ? [{ title: 'Last day to change courses', note: null, first_day: monthEnd, last_day: monthEnd, exams: false }]
      : [],

    sponsors: [
      {
        id: id(23, 1),
        name: 'Corner Cafe',
        category: 'cafe',
        logo_url: CAFE_LOGO,
        deal_text: 'Second coffee half price',
        link_url: 'https://example.com/corner-cafe',
        address: '12 Example Street',
        priority: false,
      },
    ],

    omnivox,
    loggedIn: true,
    courseworkSync: { enabled: true, status: 'ok', last_ok_at: ago(50), hidden: [], schedule: null, schedule_new: false },
    coursework: [
      due(1, 'test', 'Quiz 2', 'Calculus 2', -5, at(9)),
      due(2, 'assignment', 'Reading response 1', 'English', -7, at(23, 59)),
      due(3, 'assignment', 'WebWork 4', 'Calculus 2', 1, at(23, 59)),
      due(4, 'test', 'Quiz 3: Integrals', 'Calculus 2', 2, at(9)),
      due(5, 'assignment', 'Essay outline', 'English', 7, at(12, 30)),
      due(6, 'event', 'Open mic night', 'Student Life', 9, at(18)),
      due(7, 'assignment', 'Lab report: pendulums', 'Physics', 8, at(10)),
      due(8, 'test', 'Midterm', 'Statistics', 16, at(13)),
      due(9, 'calendar', 'Last day to drop a class', null, 20),
    ],
  };
}
