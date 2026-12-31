// src/features/coursework/CourseworkSection.tsx
import { Link } from 'react-router-dom';
import { classOf, daysToUpdate, isToDo, shown, upcoming } from '@/domain/coursework';
import type { ClassMeeting } from '@/domain/types';
import Icon from '@/components/Icon';
import { Section, rowClassName } from '@/components/Layout';
import TwoLines from '@/components/TwoLines';
import CourseworkLine from './CourseworkLine';
import { useCoursework } from './api';

const ON_HOME = 4;

/**
 * The way to the full page, on Home, with the next few tests and due dates under
 * it and a word when it is time for an update. The button is there on a quiet day
 * too: it is the only way in. Nothing at all while it loads, when it fails, or for
 * a student who does not have it.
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
  if (!data) return null;
  const isTime = daysToUpdate(data.sync, now) === 0;

  return (
    <section className="flex flex-col gap-2">
      <Link to="/coursework" className={rowClassName}>
        {/* As big as the dates under it, so the words line up. */}
        <span className="flex h-14 w-11 shrink-0 items-center justify-center rounded-full bg-raised">
          <Icon name="book" className="h-5 w-5" />
        </span>
        <TwoLines title="Tests and due dates" detail={items.length === 0 ? 'Nothing due soon' : `${items.length} coming up`} />
        <Icon name="chevron-right" className="h-5 w-5 text-muted" />
      </Link>
      <ul className="flex flex-col gap-2 empty:hidden">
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
    </section>
  );
}
