// src/features/coursework/CourseworkSection.tsx
import { Link } from 'react-router-dom';
import { classOf, daysToUpdate, isToDo, shown, upcoming } from '@/domain/coursework';
import type { ClassMeeting } from '@/domain/types';
import { MoreLink, Section, rowClassName } from '@/components/Layout';
import TwoLines from '@/components/TwoLines';
import CourseworkLine from './CourseworkLine';
import { useCoursework } from './api';

const ON_HOME = 4;

/**
 * The next few tests and due dates, on Home, and a word when it is time for an
 * update. Nothing at all while it loads, when it fails, when there is neither,
 * or for a student who does not have it.
 * Events stay on the full page: Home is for what has to be done.
 */
export default function CourseworkSection({ classes, now, zone }: { classes: readonly ClassMeeting[]; now: number; zone: string }) {
  const { data } = useCoursework();
  const items = upcoming(shown(data?.items ?? [], data?.sync.hidden ?? []).filter(isToDo), now, zone);
  // Has it, but never put anything in: the one time Home asks for something.
  if (data && data.sync.lastOkAt === null && data.items.length === 0) {
    return (
      <Section title="Tests and due dates">
        <Link to="/coursework/connect" className={rowClassName}>
          <TwoLines title="Connect Omnivox" detail="Log in to bring in your tests and due dates" />
        </Link>
      </Section>
    );
  }
  const isTime = data ? daysToUpdate(data.sync, now) === 0 : false;
  if (items.length === 0 && !isTime) return null;

  return (
    <Section title="Tests and due dates" action={<MoreLink to="/coursework">See all</MoreLink>}>
      <ul className="flex flex-col gap-2">
        {items.slice(0, ON_HOME).map((item) => (
          <li key={item.id}>
            <Link to="/coursework" className={rowClassName}>
              <CourseworkLine item={item} course={classOf(item, classes)} now={now} zone={zone} />
            </Link>
          </li>
        ))}
        {isTime && (
          <li>
            <Link to="/coursework/connect" className={rowClassName}>
              <TwoLines title="Time to check Omnivox again" detail="Log in for a quick update" />
            </Link>
          </li>
        )}
      </ul>
    </Section>
  );
}
