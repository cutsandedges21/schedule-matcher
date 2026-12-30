// src/features/spaces/ActivityList.tsx
import { describeActivity, type ActivityItem } from '@/domain/spaceMappers';
import { relativeTime } from '@/domain/relativeTime';

/** Who did what in a space, newest first. */
export default function ActivityList({
  items,
  viewerId,
  nowMs = Date.now(),
}: {
  items: ActivityItem[];
  viewerId: string;
  nowMs?: number;
}) {
  return (
    <ul className="flex flex-col gap-3 rounded-2xl bg-surface p-5">
      {items.map((item) => (
        <li key={item.id}>
          <p className="text-base leading-snug">{describeActivity(item, viewerId)}</p>
          <p className="text-sm text-muted">
            <time dateTime={item.createdAt}>{relativeTime(Date.parse(item.createdAt), nowMs)}</time>
          </p>
        </li>
      ))}
    </ul>
  );
}
