// src/features/tasks/MyTasksPage.tsx
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import { compareTasks, filterTasks, isOverdue, type TaskView } from '@/domain/tasks';
import { browserTimeZone } from '@/domain/zonedTime';
import { buttonClassName } from '@/components/Button';
import Icon from '@/components/Icon';
import { Card, InlineEmpty, Notice, PageHeader } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import Spinner from '@/components/Spinner';
import TaskItem from './TaskItem';
import { listMyTasks } from './api';
import { useTaskActions } from './useTaskActions';

const VIEWS: { value: Extract<TaskView, 'mine' | 'overdue' | 'completed'>; label: string }[] = [
  { value: 'mine', label: 'To do' },
  { value: 'overdue', label: 'Late' },
  { value: 'completed', label: 'Done' },
];

/** Everything on the student's plate, from every space, in deadline order. */
export default function MyTasksPage() {
  const { session } = useAuth();
  const userId = session?.user.id ?? '';
  const tasks = useAsyncData(() => listMyTasks(userId), [userId], 'Could not load your tasks.', 'tasks:mine');
  const actions = useTaskActions(tasks, userId);
  const [view, setView] = useState<(typeof VIEWS)[number]['value']>('mine');
  const [expanded, setExpanded] = useState<string | null>(null);
  const zone = browserTimeZone();
  const now = useNow();

  if (tasks.loading && !tasks.data) return <Spinner label="Loading your tasks" />;

  const all = tasks.data ?? [];
  const list = filterTasks(all, view, userId, now).sort(compareTasks(now));
  const overdueCount = all.filter((t) => isOverdue(t, now)).length;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-2">
      <PageHeader title="Tasks" />

      <SegmentedControl
        label="Which tasks"
        options={VIEWS.filter((v) => v.value !== 'overdue' || overdueCount > 0 || view === 'overdue').map((v) => ({
          ...v,
          count: v.value === 'overdue' ? overdueCount : undefined,
        }))}
        value={view}
        onChange={setView}
      />

      {tasks.error && <Notice tone="warning">{tasks.error}</Notice>}

      {list.length === 0 && !tasks.error ? (
        all.length === 0 ? (
          <Card className="flex flex-col items-start gap-4">
            <p className="text-base text-muted">Tasks you take on in any of your spaces land here.</p>
            <Link to="/spaces" className={buttonClassName('secondary', undefined, 'sm')}>
              Go to your spaces
            </Link>
          </Card>
        ) : (
          <InlineEmpty>{view === 'overdue' ? 'Nothing late.' : view === 'completed' ? 'Nothing finished yet.' : 'All done.'}</InlineEmpty>
        )
      ) : (
        <ul className="flex flex-col gap-2">
          {list.map((task) => (
            <li key={task.id}>
              <TaskItem
                task={task}
                viewerId={userId}
                // Your own assignment gives edit rights whatever your role, and
                // nothing on this screen needs a manager's.
                role="member"
                labelOf={(id) => (id === userId ? 'you' : 'a teammate')}
                timezone={zone}
                nowMs={now}
                expanded={expanded === task.id}
                onToggleExpanded={() => setExpanded(expanded === task.id ? null : task.id)}
                onSetStatus={actions.setStatus}
                onDelete={(t) => void actions.remove(t)}
                context={task.spaceName}
                eventHref={task.eventId ? `/spaces/${task.spaceId}/events/${task.eventId}` : null}
                busy={actions.busy}
              />
              {expanded === task.id && (
                <Link
                  to={`/spaces/${task.spaceId}/tasks?task=${task.id}`}
                  className="flex min-h-touch items-center gap-1 px-4 text-sm text-muted"
                >
                  Edit in {task.spaceName ?? 'its space'}
                  <Icon name="chevron-right" className="h-4 w-4" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
