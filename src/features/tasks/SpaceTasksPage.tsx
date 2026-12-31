// src/features/tasks/SpaceTasksPage.tsx
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { useNow } from '@/lib/useNow';
import {
  assignmentProgress,
  compareTasks,
  filterTasks,
  progressLabel,
  type SpaceTask,
  type TaskView,
} from '@/domain/tasks';
import { TIME_ZONE } from '@/domain/zonedTime';
import Button from '@/components/Button';
import Icon from '@/components/Icon';
import { InlineEmpty, Notice } from '@/components/Layout';
import SegmentedControl from '@/components/SegmentedControl';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import { useSpace } from '@/features/spaces/SpaceLayout';
import { listSpaceEvents } from '@/features/events/api';
import { listSpaceTasks } from './api';
import TaskForm from './TaskForm';
import TaskItem from './TaskItem';
import { useTaskActions } from './useTaskActions';

/** Late is only offered while something is. */
const VIEWS: { value: TaskView; label: string }[] = [
  { value: 'all', label: 'To do' },
  { value: 'mine', label: 'Mine' },
  { value: 'overdue', label: 'Late' },
  { value: 'completed', label: 'Done' },
];

type Editor = { mode: 'create'; parent: SpaceTask | null } | { mode: 'edit'; task: SpaceTask } | null;

export default function SpaceTasksPage() {
  const { space, members, me } = useSpace();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const tasks = useAsyncData(() => listSpaceTasks(space.id), [space.id], 'Could not load the tasks.', `tasks:${space.id}`);
  const events = useAsyncData(
    () => listSpaceEvents(space.id, new Date(nowMs()).toISOString(), new Date(nowMs() + 120 * 86_400_000).toISOString()),
    [space.id],
    'Could not load events.',
    `events:${space.id}:ahead`
  );
  const actions = useTaskActions(tasks, me.userId);
  const [view, setView] = useState<TaskView>('all');
  const [expanded, setExpanded] = useState<string | null>(params.get('task'));
  const [editor, setEditor] = useState<Editor>(params.get('new') ? { mode: 'create', parent: null } : null);
  const presetEventId = params.get('event');

  // A notification links to ?task=<id>: open it and bring it into view once loaded.
  const focus = params.get('task');
  useEffect(() => {
    if (!focus || !tasks.data) return;
    const target = tasks.data.find((t) => t.id === focus);
    if (target?.status === 'done') setView('completed');
    setExpanded(focus);
    requestAnimationFrame(() => document.getElementById(`task-${focus}`)?.scrollIntoView({ block: 'center' }));
  }, [focus, tasks.data]);

  const now = useNow();
  const all = tasks.data ?? [];
  const labelOf = (id: string) =>
    id === me.userId ? 'You' : `@${members.find((m) => m.userId === id)?.profile.username ?? 'former member'}`;
  const usernameOf = (id: string) => members.find((m) => m.userId === id)?.profile.username ?? '?';
  const parentTitle = (task: SpaceTask) => (task.parentId ? all.find((t) => t.id === task.parentId)?.title ?? null : null);

  function closeEditor(message?: string) {
    setEditor(null);
    if (params.get('new') || params.get('event')) setParams({}, { replace: true });
    if (message) {
      toast(message);
      void tasks.reload();
    }
  }

  const itemProps = (task: SpaceTask, context?: string | null) => ({
    task,
    viewerId: me.userId,
    role: me.role,
    labelOf,
    usernameOf,
    timezone: TIME_ZONE,
    nowMs: now,
    expanded: expanded === task.id,
    onToggleExpanded: () => setExpanded(expanded === task.id ? null : task.id),
    onSetStatus: actions.setStatus,
    onToggleMine: actions.toggleMine,
    onEdit: (t: SpaceTask) => setEditor({ mode: 'edit', task: t }),
    onDelete: (t: SpaceTask) => void actions.remove(t),
    context,
    eventHref: task.eventId ? `/spaces/${space.id}/events/${task.eventId}` : null,
    busy: actions.busy,
  });

  const counts: Partial<Record<TaskView, number>> = {
    mine: filterTasks(all, 'mine', me.userId, now).length,
    overdue: filterTasks(all, 'overdue', me.userId, now).length,
  };

  const renderEditor = () =>
    editor && (
      <TaskForm
        spaceId={space.id}
        timezone={TIME_ZONE}
        members={members}
        viewerId={me.userId}
        events={events.data ?? []}
        task={editor.mode === 'edit' ? editor.task : undefined}
        parent={editor.mode === 'create' ? editor.parent : null}
        presetEventId={editor.mode === 'create' ? presetEventId : null}
        onSaved={(message) => closeEditor(message)}
        onCancel={() => closeEditor()}
      />
    );

  if (tasks.loading && !tasks.data) return <Spinner inline label="Loading tasks" />;

  // "All": assignments as cards holding their parts, then loose tasks.
  const topLevel = all.filter((t) => t.parentId === null);
  const assignments = topLevel.filter((t) => t.isAssignment || all.some((c) => c.parentId === t.id));
  const openAssignments = assignments.filter((a) => a.status !== 'done' || all.some((c) => c.parentId === a.id && c.status !== 'done'));
  const loose = filterTasks(topLevel.filter((t) => !assignments.includes(t)), 'all', me.userId, now).sort(compareTasks(now));
  const flat = filterTasks(all, view, me.userId, now).sort(compareTasks(now));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      {editor?.mode !== 'create' || editor.parent ? (
        <Button onClick={() => setEditor({ mode: 'create', parent: null })} className="gap-1.5">
          <Icon name="plus" className="h-5 w-5" /> New task
        </Button>
      ) : null}
      {editor && (editor.mode === 'edit' || !editor.parent) && renderEditor()}

      <SegmentedControl
        label="Which tasks"
        options={VIEWS.filter((v) => v.value !== 'overdue' || counts.overdue || view === 'overdue').map((v) => ({
          ...v,
          count: counts[v.value],
        }))}
        value={view}
        onChange={setView}
      />

      {tasks.error && <Notice tone="warning">{tasks.error}</Notice>}

      {view === 'all' ? (
        <>
          {openAssignments.map((assignment) => {
            const progress = assignmentProgress(assignment, all);
            const parts = all.filter((t) => t.parentId === assignment.id).sort(compareTasks(now));
            return (
              // The assignment and its parts sit in one tray, darker than the
              // rows in it, so what belongs together reads without a label.
              <section key={assignment.id} aria-label={assignment.title} className="flex flex-col gap-1.5 rounded-2xl border-2 border-surface p-2">
                <TaskItem {...itemProps(assignment)} />
                <div className="flex items-center gap-3 px-3 py-1.5">
                  <div
                    role="progressbar"
                    aria-label={`${assignment.title}: ${progressLabel(progress)}`}
                    aria-valuenow={progress.percent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    className="h-2.5 flex-1 overflow-hidden rounded-full bg-raised"
                  >
                    <div className="h-full rounded-full bg-mint" style={{ width: `${progress.percent}%` }} />
                  </div>
                  <span className="text-sm text-muted">{progressLabel(progress)}</span>
                </div>
                <ul className="flex flex-col gap-1.5">
                  {parts.map((part) => (
                    <li key={part.id}>
                      <TaskItem {...itemProps(part)} />
                    </li>
                  ))}
                </ul>
                {editor?.mode === 'create' && editor.parent?.id === assignment.id ? (
                  renderEditor()
                ) : (
                  <Button size="sm" variant="ghost" className="self-start" onClick={() => setEditor({ mode: 'create', parent: assignment })}>
                    + Add a part
                  </Button>
                )}
              </section>
            );
          })}

          {loose.length > 0 ? (
            <ul data-tour="tasks" className="flex flex-col gap-2">
              {loose.map((task) => (
                <li key={task.id}>
                  <TaskItem {...itemProps(task)} />
                </li>
              ))}
            </ul>
          ) : (
            openAssignments.length === 0 && (
              <InlineEmpty>Nothing to do. Add a task, or split an assignment into parts and hand them out.</InlineEmpty>
            )
          )}
        </>
      ) : flat.length === 0 ? (
        <InlineEmpty>{view === 'overdue' ? 'Nothing late.' : view === 'mine' ? 'Nothing for you here.' : 'Nothing finished yet.'}</InlineEmpty>
      ) : (
        <ul className="flex flex-col gap-2">
          {flat.map((task) => (
            <li key={task.id}>
              <TaskItem {...itemProps(task, parentTitle(task))} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
