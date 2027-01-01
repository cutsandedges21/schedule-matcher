// src/features/upload/ClassCard.tsx
import { ALL_WEEKDAYS, WEEKDAY_INITIALS, WEEKDAY_LABELS } from '@/domain/constants';
import { toTimeInputValue, parseTimeToMinutes } from '@/domain/time';
import type { ExtractedClass } from '@/domain/types';
import Button from '@/components/Button';
import { GrowingField, TextField } from '@/components/Field';
import Icon from '@/components/Icon';

interface Props {
  value: ExtractedClass;
  onChange: (next: ExtractedClass) => void;
  /**
   * Omitted by the mobile sheet, which puts deletion in its own header so the
   * card can be short enough to fit on screen without scrolling.
   */
  onRemove?: () => void;
  /** Something to know before filling it in. */
  note?: string | null;
}

export default function ClassCard({ value, onChange, onRemove, note }: Props) {
  const invalidTime = value.endMinute <= value.startMinute;

  function toggleDay(day: number) {
    const days = value.days.includes(day)
      ? value.days.filter((d) => d !== day)
      : [...value.days, day].sort((a, b) => a - b);
    onChange({ ...value, days });
  }

  function setTime(field: 'startMinute' | 'endMinute', raw: string) {
    const minutes = parseTimeToMinutes(raw);
    if (minutes !== null) onChange({ ...value, [field]: minutes });
  }

  // Shown on the closed drawer, so a code the reader got wrong is still seen.
  const more = [value.courseCode, value.section && `section ${value.section}`, value.instructor].filter(Boolean).join(', ');

  return (
    <li className="flex flex-col gap-4 rounded-2xl bg-surface p-4">
      {note && <p className="text-sm text-muted">{note}</p>}
      <GrowingField
        label="Class"
        value={value.name}
        onText={(name) => onChange({ ...value, name })}
        placeholder="Calculus 2"
        className="text-lg"
      />

      <div>
        <p className="text-sm text-muted">Days</p>
        <div className="mt-1.5 flex gap-1.5">
          {ALL_WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              aria-pressed={value.days.includes(day)}
              // Was `Day 1`..`Day 7`, which tells a screen-reader user nothing.
              // The visible initial is ambiguous too — two Ts, two Ss.
              aria-label={WEEKDAY_LABELS[day]}
              onClick={() => toggleDay(day)}
              // No `min-w-touch`: seven 44px chips plus gaps cannot fit a 320px
              // phone, and a flex item's default `min-width: auto` means they
              // overflow rather than shrink. `basis-0 min-w-0` divides the row
              // evenly instead. Height stays a full 44px touch target.
              className={`min-h-touch min-w-0 flex-1 basis-0 rounded-full text-base font-medium ${
                value.days.includes(day) ? 'bg-ink text-night' : 'bg-raised text-muted'
              }`}
            >
              {WEEKDAY_INITIALS[day]}
            </button>
          ))}
        </div>
        {value.days.length === 0 && <p className="mt-1.5 text-sm text-coral">Pick at least one day.</p>}
      </div>

      <div>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              label="Starts"
              type="time"
              value={toTimeInputValue(value.startMinute)}
              onChange={(e) => setTime('startMinute', e.target.value)}
            />
          </div>
          <div className="min-w-0 flex-1">
            <TextField
              label="Ends"
              type="time"
              value={toTimeInputValue(value.endMinute)}
              onChange={(e) => setTime('endMinute', e.target.value)}
            />
          </div>
        </div>
        {invalidTime && <p className="mt-1.5 text-sm text-coral">It has to end after it starts.</p>}
      </div>

      <TextField
        label="Room"
        value={value.room ?? ''}
        onChange={(e) => onChange({ ...value, room: e.target.value || null })}
        placeholder="Optional"
      />

      <details className="group">
        <summary className="flex min-h-touch items-center justify-between gap-3 text-base">
          <span className="min-w-0 truncate text-muted">{more || 'Course code and teacher'}</span>
          <Icon name="chevron-down" className="h-5 w-5 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-2 flex flex-col gap-3">
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <TextField
                label="Course code"
                value={value.courseCode ?? ''}
                onChange={(e) => onChange({ ...value, courseCode: e.target.value || null })}
                placeholder="Optional"
              />
            </div>
            <div className="min-w-0 flex-1">
              <TextField
                label="Section"
                value={value.section ?? ''}
                onChange={(e) => onChange({ ...value, section: e.target.value || null })}
                placeholder="Optional"
              />
            </div>
          </div>
          <TextField
            label="Teacher"
            value={value.instructor ?? ''}
            onChange={(e) => onChange({ ...value, instructor: e.target.value || null })}
            placeholder="Optional"
          />
        </div>
      </details>

      {onRemove && (
        <Button variant="ghost" size="sm" onClick={onRemove} className="-mt-2 w-full text-coral">
          Remove class
        </Button>
      )}
    </li>
  );
}
