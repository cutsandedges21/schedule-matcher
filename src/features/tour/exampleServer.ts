// src/features/tour/exampleServer.ts
//
// Answers the app's requests while the tutorial runs, from the example week. A
// request that changes something is told it worked and goes nowhere. Signing in,
// the student's own profile and error reports still reach the real server.
import type { ExampleWeek } from './exampleWeek';

type Row = Record<string, unknown>;

const JSON_HEADERS = { 'content-type': 'application/json' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const nothing = () => new Response(null, { status: 204 });

/** Not columns: how much of the answer to send, and in what order. */
const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns']);

/**
 * PostgREST's filters, as far as the app needs them here: equal, one of, and
 * null. The rest are about dates, and every example is inside every range asked for.
 */
function matches(row: Row, column: string, filter: string): boolean {
  const [name, inner] = column.split('.');
  const value = row[name];
  // Not something this row carries, so not something to leave it out for.
  if (value === undefined) return true;
  if (inner !== undefined) return Array.isArray(value) && value.some((item) => matches(item as Row, inner, filter));

  const dot = filter.indexOf('.');
  const operator = filter.slice(0, dot);
  const wanted = filter.slice(dot + 1);
  if (operator === 'eq') return String(value) === wanted;
  if (operator === 'is' && wanted === 'null') return value === null;
  if (operator === 'in') return wanted.slice(1, -1).split(',').map((v) => v.replace(/^"|"$/g, '')).includes(String(value));
  return true;
}

function rowsFor(week: ExampleWeek, table: string, params: URLSearchParams): readonly object[] | null {
  switch (table) {
    case 'profiles':
      return week.profiles;
    case 'friendships':
      return week.friendships;
    case 'classes':
      return week.classes;
    case 'spaces':
      return week.spaces;
    case 'space_members':
      return week.members;
    case 'space_invites':
      return week.invites;
    case 'space_invitations':
      return week.invitees;
    case 'space_activity':
      return week.activity;
    case 'space_events':
      return week.events;
    case 'space_tasks':
      return week.tasks;
    case 'space_resources':
      return week.links;
    case 'polls':
      return week.polls;
    case 'poll_votes':
      return week.votedPolls.map((poll_id) => ({ poll_id }));
    case 'notifications':
      return week.notifications;
    case 'notification_preferences':
      return [week.notificationPreferences];
    case 'availability_preferences':
      return [week.preferences];
    case 'availability_blocks':
      return week.blocks;
    // Every college at once is the question "who is on a break?". Nobody is.
    case 'school_terms':
      return params.has('school') ? week.terms : [];
    case 'school_dates':
      return week.collegeDates;
    case 'sponsors':
      return week.sponsors;
    case 'coursework_sync':
      if (!week.omnivox) return [];
      return [week.loggedIn ? week.courseworkSync : { ...week.courseworkSync, enabled: false, last_ok_at: null }];
    case 'coursework':
      return week.loggedIn ? week.coursework : [];
    default:
      return null;
  }
}

function read(week: ExampleWeek, table: string, params: URLSearchParams, init?: RequestInit): Response {
  let rows = (rowsFor(week, table, params) ?? []) as Row[];
  for (const [column, filter] of params) {
    if (!NOT_FILTERS.has(column)) rows = rows.filter((row) => matches(row, column, filter));
  }
  // "Are these two friends?" is the one question asked with an or().
  if (table === 'friendships' && params.has('or')) {
    const pair = params.get('or') ?? '';
    rows = rows.filter((row) => pair.includes(String(row.requester_id)) && pair.includes(String(row.addressee_id)));
  }

  if (init?.method === 'HEAD') {
    return new Response(null, { status: 200, headers: { 'content-range': `*/${rows.length}` } });
  }
  if (new Headers(init?.headers).get('accept')?.includes('vnd.pgrst.object')) {
    return rows.length === 1 ? json(rows[0]) : json({ code: 'PGRST116', message: 'No rows', details: `${rows.length} rows` }, 406);
  }
  return json(rows);
}

function bodyOf(init?: RequestInit): Row {
  try {
    const body: unknown = JSON.parse(String(init?.body));
    return Array.isArray(body) ? (body[0] as Row) : (body as Row);
  } catch {
    return {};
  }
}

/** Database functions that only read. Undefined for the ones that change something. */
function call(week: ExampleWeek, name: string, args: Row): unknown {
  switch (name) {
    case 'my_spaces':
      return week.spaces;
    case 'public_spaces':
      return week.publicSpaces;
    case 'my_space_invitations':
      return [];
    case 'my_class_days':
      return week.daysOff.filter((d) => d.day >= String(args.p_from) && d.day <= String(args.p_to));
    case 'space_availability':
      return { members: week.availability };
    case 'get_poll_results':
      return week.results[String(args.p_poll_id)] ?? null;
    default:
      return undefined;
  }
}

export function exampleServer(week: ExampleWeek): (url: string, init?: RequestInit) => Response | null {
  return (address, init) => {
    const url = new URL(address, 'http://example.invalid');
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = /\/rest\/v1\/(rpc\/)?([^/]+)$/.exec(url.pathname);

    // Where the example file would open. The page is out of reach, so nobody gets there.
    if (url.pathname.includes('/storage/v1/object/sign/')) {
      const paths = bodyOf(init).paths;
      return json((Array.isArray(paths) ? paths : []).map((file) => ({ error: null, path: file, signedURL: `/object/sign/${file}?token=example` })));
    }

    // Who they are is never made up. Photos and emails are written to, so not sent.
    if (!path) return url.pathname.startsWith('/auth/') ? null : nothing();
    const [, isCall, name] = path;

    if (isCall) {
      const answer = call(week, name, bodyOf(init));
      return answer === undefined ? nothing() : json(answer);
    }

    if (method !== 'GET' && method !== 'HEAD') {
      // Something breaking during the tutorial is still worth hearing about, and
      // it still counts as a day the app was opened.
      const real = name === 'client_errors' || (name === 'app_events' && bodyOf(init).kind === 'open');
      return real ? null : nothing();
    }

    if (name === 'profiles') {
      if (url.searchParams.get('id') === `eq.${week.viewerId}`) return null;
      // Refused, so that nobody is remembered as having no photo.
      if (url.searchParams.has('avatar_url')) return json({ message: 'Not during the tutorial.' }, 400);
    }
    return read(week, name, url.searchParams, { ...init, method });
  };
}
