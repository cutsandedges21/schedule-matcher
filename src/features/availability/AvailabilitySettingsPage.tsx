// src/features/availability/AvailabilitySettingsPage.tsx
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsyncData } from '@/lib/useAsyncData';
import { useBusyAction } from '@/lib/useBusyAction';
import { messageOf } from '@/lib/supabaseErrors';
import { draftToInstants } from '@/domain/events';
import {
  browserTimeZone,
  formatRangeIn,
  isDateKey,
  parseTimeInput,
  todayIn,
  toTimeInput,
} from '@/domain/zonedTime';
import type { AvailabilityPreferences } from '@/domain/availability';
import BackButton from '@/components/BackButton';
import Button from '@/components/Button';
import { CheckboxField, TextField } from '@/components/Field';
import Icon from '@/components/Icon';
import { Badge, Card, Notice, PageHeader, Section } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import Spinner from '@/components/Spinner';
import TimeZoneSelect from '@/components/TimeZoneSelect';
import { useConfirm } from '@/components/ConfirmDialog';
import { useToast } from '@/components/Toast';
import TermSection from '@/features/school/TermSection';
import { addBlock, deleteBlock, getMyAvailability, savePreferences, saveTimezone } from './api';

const KIND_OPTIONS: { value: 'busy' | 'free'; label: string }[] = [
  { value: 'busy', label: 'I’m busy' },
  { value: 'free', label: 'I’m free' },
];

export default function AvailabilitySettingsPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const toast = useToast();
  const confirm = useConfirm();
  const { busy, run } = useBusyAction();
  const data = useAsyncData(() => getMyAvailability(userId), [userId], 'Could not load your availability.', 'availability:mine');

  // Only what has been picked and not saved, so the saved values can still arrive.
  const [pickedZone, setPickedZone] = useState<string | null>(null);
  const [edited, setEdited] = useState<AvailabilityPreferences | null>(null);
  const [kind, setKind] = useState<'busy' | 'free'>('busy');
  const [date, setDate] = useState(() => todayIn(browserTimeZone(), Date.now()));
  const [start, setStart] = useState(13 * 60);
  const [end, setEnd] = useState(15 * 60);
  const [label, setLabel] = useState('');
  const [blockError, setBlockError] = useState<string | null>(null);

  if (data.loading && !data.data) return <Spinner label="Loading your availability" />;

  const saved = data.data;
  const displayZone = saved?.timezone ?? browserTimeZone();
  const zone = pickedZone ?? displayZone;
  const prefs = edited ?? saved?.preferences ?? null;

  function saveZone() {
    void run(async () => {
      try {
        await saveTimezone(userId, zone);
        await data.reload();
        setPickedZone(null);
        toast('Time zone saved.');
      } catch (caught) {
        toast(messageOf(caught, 'Could not save your time zone.'), 'error');
      }
    });
  }

  function savePrefs() {
    if (!prefs) return;
    if (prefs.latestMinute <= prefs.earliestMinute) {
      toast('Your latest time has to be after your earliest.', 'error');
      return;
    }
    void run(async () => {
      try {
        await savePreferences(userId, prefs);
        await data.reload();
        setEdited(null);
        toast('Preferences saved.');
      } catch (caught) {
        toast(messageOf(caught, 'Could not save your preferences.'), 'error');
      }
    });
  }

  function add(e: FormEvent) {
    e.preventDefault();
    setBlockError(null);
    if (!isDateKey(date)) return setBlockError('Pick a date.');
    if (start === end) return setBlockError('The end has to be after the start.');
    const { startsAt, endsAt } = draftToInstants({ date, startMinute: start, endMinute: end, timezone: displayZone });
    if (endsAt <= Date.now()) return setBlockError('That time has already passed.');

    void run(async () => {
      try {
        await addBlock(userId, { kind, label, start: startsAt, end: endsAt });
        setLabel('');
        await data.reload();
        toast(kind === 'busy' ? 'Marked as busy.' : 'Marked as free.');
      } catch (caught) {
        setBlockError(messageOf(caught, 'Could not add that.'));
      }
    });
  }

  async function remove(id: string) {
    if (!(await confirm({ title: 'Remove this change?', confirmLabel: 'Remove', destructive: true }))) return;
    void run(async () => {
      try {
        await deleteBlock(id);
        await data.reload();
      } catch (caught) {
        toast(messageOf(caught, 'Could not remove that.'), 'error');
      }
    });
  }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-6 px-4 pt-2">
      <BackButton to="/schedule" />
      <PageHeader title="Breaks and hours" subtitle="So we know when you’re really free." />

      {data.error && <Notice tone="warning">{data.error}</Notice>}

      <TermSection />

      <Section title="Just this once">
        <Card>
          <form onSubmit={add} className="flex flex-col gap-4">
            <SegmentedControl label="This time I am" options={KIND_OPTIONS} value={kind} onChange={setKind} />
            <TextField label="Day" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <TextField
                label="From"
                type="time"
                value={toTimeInput(start)}
                onChange={(e) => {
                  const minute = parseTimeInput(e.target.value);
                  if (minute !== null) setStart(minute);
                }}
              />
              <TextField
                label="To"
                type="time"
                value={toTimeInput(end)}
                onChange={(e) => {
                  const minute = parseTimeInput(e.target.value);
                  if (minute !== null) setEnd(minute);
                }}
              />
            </div>
            <TextField
              label="What is it?"
              placeholder={kind === 'busy' ? 'Dentist (optional)' : 'Class cancelled (optional)'}
              hint="Only spaces with full details see this."
              maxLength={80}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            {blockError && <Notice tone="error">{blockError}</Notice>}
            <Button type="submit" variant="secondary" disabled={busy}>
              Add
            </Button>
          </form>
        </Card>

        {(saved?.blocks.length ?? 0) > 0 && (
          <ul className="mt-2 flex flex-col gap-2">
            {saved!.blocks.map((block) => (
              <li key={block.id} className="flex min-h-[64px] items-center gap-3 rounded-xl bg-surface py-2 pl-5 pr-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-medium">
                    {block.label ?? (block.kind === 'busy' ? 'Busy' : 'Free')}
                  </span>
                  <span className="block truncate text-sm text-muted">{formatRangeIn(block.start, block.end, displayZone)}</span>
                </span>
                {block.label && <Badge tone={block.kind === 'busy' ? 'grey' : 'green'}>{block.kind === 'busy' ? 'Busy' : 'Free'}</Badge>}
                <button
                  type="button"
                  aria-label={`Remove ${block.label ?? 'this change'}`}
                  disabled={busy}
                  onClick={() => void remove(block.id)}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-raised"
                >
                  <Icon name="x" className="h-5 w-5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {prefs && (
        <Section title="Hours you like">
          <Card className="flex flex-col gap-4">
            <p className="text-base text-muted">Times outside these still show up, just lower in the list.</p>
            <div className="grid grid-cols-2 gap-2">
              <TextField
                label="Not before"
                type="time"
                value={toTimeInput(prefs.earliestMinute)}
                onChange={(e) => {
                  const minute = parseTimeInput(e.target.value);
                  if (minute !== null) setEdited({ ...prefs, earliestMinute: minute });
                }}
              />
              <TextField
                label="Not after"
                type="time"
                value={toTimeInput(prefs.latestMinute % 1440)}
                onChange={(e) => {
                  const minute = parseTimeInput(e.target.value);
                  if (minute !== null) setEdited({ ...prefs, latestMinute: minute === 0 ? 1440 : minute });
                }}
              />
            </div>
            <CheckboxField
              className="-my-1"
              label="Keep weekends free"
              checked={prefs.avoidWeekends}
              onChange={(e) => setEdited({ ...prefs, avoidWeekends: e.target.checked })}
            />
            {/* Saving is also what lets a student with no classes count as free,
                so an unsaved default has to say that it does nothing yet. */}
            {!saved?.preferencesSaved && (
              <p className="text-sm text-butter">Not saved yet. No classes? Save these so spaces can still count you in.</p>
            )}
            <Button variant="secondary" disabled={busy} onClick={savePrefs}>
              Save hours
            </Button>
          </Card>
        </Section>
      )}

      <Section title="Time zone">
        <Card className="flex flex-col gap-3">
          <TimeZoneSelect value={zone} onChange={setPickedZone} label="Your classes are in" />
          {!saved?.timezone && <p className="text-sm text-butter">Not saved yet. Spaces assume Montreal until you save.</p>}
          {zone !== saved?.timezone && (
            <Button variant="secondary" disabled={busy} onClick={saveZone}>
              Save time zone
            </Button>
          )}
        </Card>
      </Section>
    </main>
  );
}
