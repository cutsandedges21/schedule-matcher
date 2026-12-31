// supabase/functions/omnivox-ingest/payload.ts
//
// Checks what the connector sends. Anything unexpected is refused, not dropped:
// a field we did not ask for means it leaks something, and that should show up
// as an error. Errors name the field, never its value.

const DAY = 86_400_000;
/** Two busy terms, every club and the whole calendar stay well under this. */
const MAX_ITEMS = 1000;
const YEAR = 366 * DAY;

const KINDS = ['test', 'assignment', 'event', 'calendar'] as const;
/** Nobody has more meetings in a week. */
const MAX_CLASSES = 60;

export interface IngestItem {
  source_id: string;
  kind: (typeof KINDS)[number];
  title: string;
  course_name: string | null;
  course_code: string | null;
  section: string | null;
  due_at: string;
  all_day: boolean;
}

/** One meeting, in the shape the app's own schedule form uses. */
export interface IngestClass {
  name: string;
  instructor: string | null;
  room: string | null;
  courseCode: string | null;
  section: string | null;
  days: number[];
  startMinute: number;
  endMinute: number;
}

/** `term` is Omnivox's own, "20271". `missed` counts lines that could not be read. */
export interface IngestSchedule {
  term: string;
  missed: number;
  classes: IngestClass[];
}

/** `schedule` is null when it was not out yet or could not be read. 'still_on' only asks, and writes nothing. */
export type Payload = { items: IngestItem[]; schedule: IngestSchedule | null } | { status: 'error' | 'still_on' };
export type Checked = { ok: true; payload: Payload } | { ok: false; error: string };

const ITEM_FIELDS = ['source_id', 'kind', 'title', 'course_name', 'course_code', 'section', 'due_at', 'all_day'];

const CLASS_FIELDS = ['name', 'instructor', 'room', 'courseCode', 'section', 'days', 'startMinute', 'endMinute'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const hasExactly = (value: Record<string, unknown>, fields: string[]) =>
  Object.keys(value).length === fields.length && fields.every((f) => Object.hasOwn(value, f));
const isText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

/** The first field that is wrong, or null. */
function wrongField(item: unknown, now: number): string | null {
  if (!isRecord(item) || !hasExactly(item, ITEM_FIELDS)) return 'fields';
  if (!isText(item.source_id, 200) || !/^(travail|lea|event|calendar):/.test(item.source_id as string)) return 'source_id';
  if (!(KINDS as readonly unknown[]).includes(item.kind)) return 'kind';
  if (!isText(item.title, 200)) return 'title';
  if (item.course_name !== null && !isText(item.course_name, 200)) return 'course_name';
  if (item.course_code !== null && !isText(item.course_code, 40)) return 'course_code';
  if (item.section !== null && !isText(item.section, 40)) return 'section';
  if (typeof item.all_day !== 'boolean') return 'all_day';
  if (typeof item.due_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(item.due_at)) return 'due_at';
  const due = Date.parse(item.due_at);
  return Number.isNaN(due) || Math.abs(due - now) > YEAR ? 'due_at' : null;
}

const isCount = (value: unknown, max: number): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max;

/** The first thing wrong with a schedule, or null. */
function wrongSchedule(schedule: unknown): string | null {
  if (!isRecord(schedule) || !hasExactly(schedule, ['term', 'missed', 'classes'])) return 'FIELDS';
  if (typeof schedule.term !== 'string' || !/^20\d{2}[123]$/.test(schedule.term)) return 'TERM';
  if (!isCount(schedule.missed, 1000)) return 'MISSED';
  if (!Array.isArray(schedule.classes) || schedule.classes.length === 0 || schedule.classes.length > MAX_CLASSES) return 'CLASSES';
  for (const c of schedule.classes) {
    if (!isRecord(c) || !hasExactly(c, CLASS_FIELDS)) return 'CLASS_FIELDS';
    if (!isText(c.name, 120)) return 'CLASS_NAME';
    // As long as the app's own form allows.
    for (const [field, max] of [['instructor', 120], ['room', 60], ['courseCode', 30], ['section', 20]] as const) {
      if (c[field] !== null && !isText(c[field], max)) return `CLASS_${field.toUpperCase()}`;
    }
    if (!Array.isArray(c.days) || c.days.length !== 1 || !isCount(c.days[0], 7) || c.days[0] === 0) return 'CLASS_DAYS';
    if (!isCount(c.startMinute, 1439) || !isCount(c.endMinute, 1440) || c.endMinute <= c.startMinute) return 'CLASS_TIMES';
  }
  return null;
}

export function checkPayload(body: unknown, now: number): Checked {
  const refuse = (error: string): Checked => ({ ok: false, error });
  if (!isRecord(body)) return refuse('BAD_BODY');

  if (hasExactly(body, ['status'])) {
    const { status } = body;
    return status === 'error' || status === 'still_on' ? { ok: true, payload: { status } } : refuse('BAD_STATUS');
  }
  if (!hasExactly(body, ['items', 'schedule'])) return refuse('BAD_BODY');
  if (!Array.isArray(body.items) || body.items.length > MAX_ITEMS) return refuse('BAD_ITEMS');
  for (const item of body.items) {
    const field = wrongField(item, now);
    if (field) return refuse(`BAD_ITEM_${field.toUpperCase()}`);
  }
  const wrong = body.schedule === null ? null : wrongSchedule(body.schedule);
  if (wrong) return refuse(`BAD_SCHEDULE_${wrong}`);
  return { ok: true, payload: { items: body.items as IngestItem[], schedule: body.schedule as IngestSchedule | null } };
}
