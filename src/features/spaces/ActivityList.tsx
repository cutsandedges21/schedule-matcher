// src/features/spaces/ActivityList.tsx
import { nowMs } from '@/lib/pretend';
import { describeActivity, type ActivityItem } from '@/domain/spaceMappers';
import { relativeTime } from '@/domain/relativeTime';

/** Who did what in a space, newest first. */
export default function ActivityList({
  items,
  viewerId,
  at = nowMs(),
}: {
  items: ActivityItem[];
  viewerId: string;
  at?: number;
}) {
  return (
    <ul className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      {items.map((item) => (
        <li key={item.id}>
          <p className="text-base leading-snug">{describeActivity(item, viewerId)}</p>
          <p className="text-sm text-muted">
            <time dateTime={item.createdAt}>{relativeTime(Date.parse(item.createdAt), at)}</time>
          </p>
        </li>
      ))}
    </ul>
  );
}
