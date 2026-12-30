// src/features/schedule/ClassDetails.tsx
import { CLASS_COLORS } from '@/domain/color';
import { formatMinuteRange } from '@/domain/time';
import { WEEKDAY_LABELS } from '@/domain/constants';
import type { ClassMeeting } from '@/domain/types';
import Icon from '@/components/Icon';

interface Props {
  meeting: ClassMeeting;
  onClose: () => void;
}

/**
 * The read-only card for the class that was tapped.
 *
 * A block only fits its room when it is tall enough, and a phone's week view
 * drops the room entirely, so this card is where the room is always readable —
 * on your own schedule and on a friend's alike.
 */
export default function ClassDetails({ meeting, onClose }: Props) {
  const palette = CLASS_COLORS[meeting.color] ?? CLASS_COLORS.indigo;
  const code = [meeting.courseCode, meeting.section && `section ${meeting.section}`].filter(Boolean).join(', ');
  const days = [...meeting.days].sort((a, b) => a - b).map((d) => WEEKDAY_LABELS[d]).join(', ');

  return (
    <section aria-label={`${meeting.name} details`} className={`rounded-2xl p-5 ${palette.block} ${palette.text}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-heading font-medium">{meeting.name}</p>
          {code && <p className="text-sm">{code}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="-mr-2 -mt-2 flex min-h-touch min-w-touch shrink-0 items-center justify-center rounded-full"
          aria-label="Close details"
        >
          <Icon name="x" className="h-5 w-5" />
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-5 gap-y-1 text-base">
        <dt>Room</dt>
        <dd className="font-medium">{meeting.room ?? 'Not listed'}</dd>
        <dt>When</dt>
        <dd className="font-medium">
          {days}, {formatMinuteRange(meeting.startMinute, meeting.endMinute)}
        </dd>
        {meeting.instructor && (
          <>
            <dt>Teacher</dt>
            <dd className="font-medium">{meeting.instructor}</dd>
          </>
        )}
      </dl>
    </section>
  );
}
