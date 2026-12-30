// src/features/availability/FindTimePage.tsx
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import {
  describeMisses,
  explainNoResult,
  findSlots,
  MAX_RANGE_DAYS,
  type MemberAvailability,
  type Slot,
  type SlotMode,
  type SlotSearchResult,
} from '@/domain/availability';
import { joinNames } from '@/domain/plan';
import { formatMinuteRange } from '@/domain/time';
import {
  addDays,
  browserTimeZone,
  daysBetween,
  epochToZoned,
  formatDateKey,
  formatSpanIn,
  parseTimeInput,
  timeZoneCity,
  todayIn,
  toTimeInput,
  zonedToEpoch,
} from '@/domain/zonedTime';
import Button from '@/components/Button';
import Chips from '@/components/Chips';
import { CheckboxField, TextField } from '@/components/Field';
import { Notice, Section } from '@/components/Layout';
import MoreOptions from '@/components/MoreOptions';
import PeoplePicker from '@/components/PeoplePicker';
import SegmentedControl from '@/components/SegmentedControl';
import { useSpace } from '@/features/spaces/SpaceLayout';
import WhereToMeet from '@/features/sponsors/WhereToMeet';
import AvailabilityHeatmap from './AvailabilityHeatmap';
import { fetchSpaceAvailability } from './api';

const DURATIONS = [
  { value: '30', label: '30 min' },
  { value: '60', label: '1 h' },
  { value: '90', label: '1 h 30' },
  { value: '120', label: '2 h' },
  { value: '180', label: '3 h' },
];

type When = '7' | '14' | 'dates';

const WHENS: { value: When; label: string }[] = [
  { value: '7', label: '7 days' },
  { value: '14', label: '2 weeks' },
  { value: 'dates', label: 'Pick dates' },
];

const MODES: { value: SlotMode; label: string }[] = [
  { value: 'everyone', label: 'Everyone' },
  { value: 'most', label: 'Most people' },
];

interface Search {
  result: SlotSearchResult;
  members: MemberAvailability[];
  duration: number;
  searchedAt: number;
}

/**
 * When, how long, who, then a list of times. Each one can be planned on the
 * spot, or a few can go to a vote. Everything else has a sensible answer
 * already and sits under More options.
 */
export default function FindTimePage() {
  const { space, members, me } = useSpace();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  // A reschedule or a poll can name what this is for; it rides along to the event.
  const title = params.get('title') ?? '';
  const zone = space.timezone;
  const today = todayIn(zone, Date.now());

  const [when, setWhen] = useState<When>('7');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(addDays(today, 6));
  const [windowStart, setWindowStart] = useState(9 * 60);
  const [windowEnd, setWindowEnd] = useState(21 * 60);
  const [duration, setDuration] = useState('60');
  const [mode, setMode] = useState<SlotMode>('everyone');
  const [weekends, setWeekends] = useState(true);
  const [included, setIncluded] = useState<Set<string>>(() => new Set(members.map((m) => m.userId)));
  const [search, setSearch] = useState<Search | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Null until the group is going to vote; then the times picked so far. */
  const [forPoll, setForPoll] = useState<Set<number> | null>(null);
  const { busy, run } = useBusyAction();
  const resultsRef = useRef<HTMLDivElement>(null);

  // The answer lands below the fold on a phone, so bring it up.
  useEffect(() => {
    if (search) resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [search]);

  const labelOf = (id: string) => {
    if (id === me.userId) return 'You';
    return `@${members.find((m) => m.userId === id)?.profile.username ?? 'member'}`;
  };

  function find(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const start = when === 'dates' ? fromDate : today;
    const end = when === 'dates' ? toDate : addDays(today, Number(when) - 1);
    const span = daysBetween(start, end);
    if (span < 0) return setError('The end date has to be on or after the start date.');
    if (span + 1 > MAX_RANGE_DAYS) return setError(`Search at most ${MAX_RANGE_DAYS} days at a time.`);
    if (included.size === 0) return setError('Pick at least one person.');

    void run(async () => {
      try {
        const from = zonedToEpoch(start, 0, zone);
        const to = zonedToEpoch(addDays(end, 1), 0, zone);
        const everyone = await fetchSpaceAvailability(space.id, from, to, me.userId, labelOf);
        const chosen = everyone.filter((m) => included.has(m.id));
        const now = Date.now();
        const result = findSlots(chosen, {
          timezone: zone,
          fromDate: start,
          toDate: end,
          windowStartMinute: windowStart,
          windowEndMinute: windowEnd,
          durationMinutes: Number(duration),
          stepMinutes: 30,
          mode,
          includeWeekends: weekends,
          nowMs: now,
          maxSuggestions: 5,
        });
        setForPoll(null);
        setSearch({ result, members: chosen, duration: Number(duration), searchedAt: now });
      } catch (caught) {
        setError(messageOf(caught, 'Could not check availability.'));
      }
    });
  }

  function schedule(slot: Slot) {
    const query = new URLSearchParams({ start: String(slot.start), end: String(slot.end), title });
    navigate(`/spaces/${space.id}/events/new?${query}`);
  }

  function makePoll() {
    if (!search || !forPoll) return;
    const query = new URLSearchParams({
      kind: 'schedule',
      title,
      duration: String(search.duration),
      slots: [...forPoll].sort((a, b) => a - b).join(','),
    });
    navigate(`/spaces/${space.id}/polls/new?${query}`);
  }

  function toggleForPoll(start: number) {
    setForPoll((current) => {
      const next = new Set(current);
      if (!next.delete(start)) next.add(start);
      return next;
    });
  }

  const result = search?.result;
  const counted = result?.countedIds.length ?? 0;
  const hours = formatMinuteRange(windowStart, windowEnd);

  return (
    <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <form onSubmit={find} className="flex flex-col gap-6">
        <Question label="When?">
          <Chips label="When" options={WHENS} value={when} onChange={setWhen} />
          {when === 'dates' && (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <TextField label="From" type="date" value={fromDate} min={today} onChange={(e) => setFromDate(e.target.value)} />
              <TextField label="To" type="date" value={toDate} min={fromDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          )}
        </Question>

        <Question label="How long?">
          <Chips label="How long" options={DURATIONS} value={duration} onChange={setDuration} />
        </Question>

        <Question label="Who?">
          <PeoplePicker
            label="Who to include"
            people={members.map((m) => ({
              id: m.userId,
              username: m.profile.username,
              name: m.userId === me.userId ? 'You' : m.profile.username,
            }))}
            picked={included}
            onToggle={(id) =>
              setIncluded((current) => {
                const next = new Set(current);
                if (!next.delete(id)) next.add(id);
                return next;
              })
            }
          />
        </Question>

        <MoreOptions summary={`${hours}, ${weekends ? 'weekends too' : 'weekdays only'}`}>
          <div className="grid grid-cols-2 gap-2">
            <TextField
              label="Not before"
              type="time"
              value={toTimeInput(windowStart)}
              onChange={(e) => {
                const minute = parseTimeInput(e.target.value);
                if (minute !== null) setWindowStart(minute);
              }}
            />
            <TextField
              label="Done by"
              type="time"
              value={toTimeInput(windowEnd % 1440)}
              onChange={(e) => {
                const minute = parseTimeInput(e.target.value);
                if (minute !== null) setWindowEnd(minute === 0 ? 1440 : minute);
              }}
            />
          </div>
          <CheckboxField label="Weekends too" checked={weekends} onChange={(e) => setWeekends(e.target.checked)} />
          <div>
            <p className="mb-1.5 text-sm text-muted">Has to work for</p>
            <SegmentedControl label="Has to work for" options={MODES} value={mode} onChange={setMode} />
          </div>
          {zone !== browserTimeZone() && (
            <p className="text-sm text-muted">
              Times are in {timeZoneCity(zone)} time. Everyone is matched on their own clock.
            </p>
          )}
        </MoreOptions>

        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" disabled={busy}>
          {busy ? 'Checking schedules…' : 'Find times'}
        </Button>
      </form>

      {result && search && (
        <div ref={resultsRef} className="flex scroll-mt-4 flex-col gap-6">
          {result.unknownIds.length > 0 && (
            <Notice tone="warning">
              No schedule to check for {joinNames(result.unknownIds.map(labelOf))}, so they could be busy at any of these.
            </Notice>
          )}

          {result.reason && (
            <Notice tone={result.fellBack ? 'warning' : 'error'}>
              {explainNoResult(result.reason, { durationMinutes: search.duration })}
            </Notice>
          )}

          {result.suggestions.length > 0 && (
            <Section title={result.fellBack ? 'Closest times' : 'These work'}>
              <ul className="flex flex-col gap-2">
                {result.suggestions.map((slot) => (
                  <li key={slot.start}>
                    <SlotRow
                      slot={slot}
                      counted={counted}
                      zone={zone}
                      labelOf={labelOf}
                      voting={forPoll !== null}
                      picked={forPoll?.has(slot.start) ?? false}
                      onPlan={() => schedule(slot)}
                      onPick={() => toggleForPoll(slot.start)}
                    />
                  </li>
                ))}
              </ul>

              {result.suggestions.length > 1 &&
                (forPoll === null ? (
                  <Button className="mt-3 w-full" variant="secondary" onClick={() => setForPoll(new Set())}>
                    Let the group vote
                  </Button>
                ) : (
                  <div className="mt-3 flex gap-2">
                    <Button variant="ghost" onClick={() => setForPoll(null)}>
                      Cancel
                    </Button>
                    <Button className="flex-1" disabled={forPoll.size < 2} onClick={makePoll}>
                      {forPoll.size < 2 ? 'Pick 2 or more' : `Poll with ${forPoll.size} times`}
                    </Button>
                  </div>
                ))}
            </Section>
          )}

          {result.suggestions.length > 0 && <WhereToMeet group={members.map((m) => m.profile.school)} />}

          {counted > 0 && (
            <MoreOptions label="See every hour">
              <AvailabilityHeatmap
                grid={result.grid}
                countedTotal={counted}
                labelOf={labelOf}
                timeZone={zone}
                nowMs={search.searchedAt}
              />
            </MoreOptions>
          )}
        </div>
      )}
    </div>
  );
}

function Question({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3 text-heading font-medium">{label}</h2>
      {children}
    </section>
  );
}

/** Lime only when it works for everyone; otherwise it says who would miss out. */
function SlotRow({
  slot,
  counted,
  zone,
  labelOf,
  voting,
  picked,
  onPlan,
  onPick,
}: {
  slot: Slot;
  counted: number;
  zone: string;
  labelOf: (id: string) => string;
  voting: boolean;
  picked: boolean;
  onPlan: () => void;
  onPick: () => void;
}) {
  const everyone = slot.available.length === counted;
  const misses = describeMisses(slot.preferenceMisses, labelOf);
  const date = formatDateKey(epochToZoned(slot.start, zone).date);
  const span = formatSpanIn(slot.start, slot.end, zone);
  const notes = [
    slot.unavailable.length > 0 && `Without ${joinNames(slot.unavailable.map(labelOf))}`,
    ...misses,
  ].filter(Boolean);

  return (
    <div className={`flex items-center gap-3 rounded-[30px] py-2 pl-6 pr-2 ${everyone ? 'bg-free text-night' : 'bg-surface text-ink'}`}>
      <div className="min-w-0 flex-1 py-1">
        <p className="text-sm">{date}</p>
        <p className="text-lg font-medium leading-tight tabular-nums">{span}</p>
        {notes.length > 0 && <p className={`mt-0.5 text-sm ${everyone ? '' : 'text-butter'}`}>{notes.join('. ')}</p>}
      </div>
      {voting ? (
        <button
          type="button"
          aria-pressed={picked}
          aria-label={`Add ${date}, ${span} to the poll`}
          onClick={onPick}
          className={`min-h-touch shrink-0 rounded-full border-2 px-5 text-base font-semibold ${
            picked
              ? everyone
                ? 'border-night bg-night text-ink'
                : 'border-ink bg-ink text-night'
              : 'border-current'
          }`}
        >
          {picked ? 'Added' : 'Add'}
        </button>
      ) : (
        <button
          type="button"
          aria-label={`Plan ${date}, ${span}`}
          onClick={onPlan}
          className={`min-h-touch shrink-0 rounded-full px-5 text-base font-semibold active:opacity-80 ${
            everyone ? 'bg-night text-ink' : 'bg-raised text-ink'
          }`}
        >
          Plan
        </button>
      )}
    </div>
  );
}
