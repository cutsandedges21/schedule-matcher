// src/features/tasks/TaskItem.tsx
import { Link } from 'react-router-dom';
import {
  canDeleteTask,
  canEditTask,
  isOverdue,
  PRIORITY_LABELS,
  type SpaceTask,
  type TaskStatus,
} from '@/domain/tasks';
import { relativeDue } from '@/domain/relativeTime';
import { joinNames } from '@/domain/plan';
import { formatInstantIn } from '@/domain/zonedTime';
import type { SpaceRole } from '@/domain/spaces';
import Avatar from '@/components/Avatar';
import Button, { buttonClassName } from '@/components/Button';
import Icon from '@/components/Icon';
import { Badge } from '@/components/Layout';

export interface TaskItemProps {
  task: SpaceTask;
  viewerId: string;
  role: SpaceRole;
  labelOf: (userId: string) => string;
  /** For the faces on the right. Omitted on My Tasks, where every one of them would be you. */
  usernameOf?: (userId: string) => string;
  timezone: string;
  nowMs: number;
  expanded: boolean;
  onToggleExpanded: () => void;
  onSetStatus: (task: SpaceTask, status: TaskStatus) => void;
  /** Omitted where the full assignee list is not loaded (My Tasks): claiming would overwrite it. */
  onToggleMine?: (task: SpaceTask) => void;
  /** Omitted where the edit form cannot open (My Tasks links to the space instead). */
  onEdit?: (task: SpaceTask) => void;
  onDelete: (task: SpaceTask) => void;
  /** "Lab report" — shown on subtasks listed outside their assignment. */
  context?: string | null;
  eventHref?: string | null;
  busy: boolean;
}

function whoText(ids: string[], viewerId: string, labelOf: (id: string) => string): string {
  if (ids.length === 0) return 'Nobody is on it yet.';
  if (ids.length === 1) return ids[0] === viewerId ? 'You’re on it.' : `${labelOf(ids[0])} is on it.`;
  return `${joinNames(ids.map(labelOf))} are on it.`;
}

export default function TaskItem(props: TaskItemProps) {
  const { task, viewerId, role, labelOf, timezone, nowMs, expanded, busy } = props;
  const done = task.status === 'done';
  const overdue = isOverdue(task, nowMs);
  const editable = canEditTask(task, viewerId, role);
  const mine = task.assigneeIds.includes(viewerId);

  const due =
    task.dueAt === null || done
      ? null
      : overdue
        ? `${relativeDue(task.dueAt, nowMs).replace(' overdue', '')} late`
        : `Due ${relativeDue(task.dueAt, nowMs)}`;
  const urgent = !done && (task.priority === 'high' || task.priority === 'urgent');
  const facts = [props.context, task.status === 'in_progress' ? 'In progress' : null].filter(Boolean).join(', ');

  return (
    <div id={`task-${task.id}`} className="rounded-xl bg-surface">
      <div className="flex items-center gap-0.5 pl-1.5">
        {/* The label is only here to make a 24px circle a full thumb wide. */}
        <label className="flex min-h-[64px] w-11 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={done}
            disabled={!editable || busy}
            onChange={() => props.onSetStatus(task, done ? 'todo' : 'done')}
            aria-label={done ? `Mark "${task.title}" as not done` : `Mark "${task.title}" as done`}
          />
        </label>
        <button
          type="button"
          onClick={props.onToggleExpanded}
          aria-expanded={expanded}
          className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-3 pr-4 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className={`block text-base font-medium leading-snug ${done ? 'text-muted line-through' : ''}`}>{task.title}</span>
            {(due || facts) && (
              <span className="block truncate text-sm text-muted">
                {due && <span className={overdue ? 'text-coral' : ''}>{due}</span>}
                {due && facts && ', '}
                {facts}
              </span>
            )}
          </span>
          {urgent && <Badge tone={task.priority === 'urgent' ? 'red' : 'yellow'}>{PRIORITY_LABELS[task.priority]}</Badge>}
          {props.usernameOf && task.assigneeIds.length > 0 && (
            <span className="flex shrink-0 -space-x-2">
              {task.assigneeIds.slice(0, 3).map((id) => (
                <span key={id} className="rounded-full ring-2 ring-surface">
                  <Avatar username={props.usernameOf!(id)} size="sm" />
                </span>
              ))}
            </span>
          )}
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-3 px-4 pb-4 text-base">
          {task.description && <p className="whitespace-pre-line">{task.description}</p>}
          <p className="text-sm text-muted">
            {task.dueAt !== null && `Due ${formatInstantIn(task.dueAt, timezone)}. `}
            {whoText(task.assigneeIds, viewerId, labelOf)}{' '}
            {task.createdBy && `Added by ${labelOf(task.createdBy)}. `}
            {done && task.completedBy && `Finished by ${labelOf(task.completedBy)}.`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {task.linkUrl && (
              <a href={task.linkUrl} target="_blank" rel="noopener noreferrer" className={buttonClassName('secondary', 'gap-1.5', 'sm')}>
                Link
                <Icon name="external" className="h-4 w-4" />
              </a>
            )}
            {props.eventHref && (
              <Link to={props.eventHref} className={buttonClassName('secondary', undefined, 'sm')}>
                Event
              </Link>
            )}
            {props.onToggleMine && (
              <Button size="sm" variant={mine ? 'secondary' : 'primary'} disabled={busy} onClick={() => props.onToggleMine?.(task)}>
                {mine ? 'Drop it' : 'I’ll do it'}
              </Button>
            )}
            {editable && !done && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busy}
                onClick={() => props.onSetStatus(task, task.status === 'in_progress' ? 'todo' : 'in_progress')}
              >
                {task.status === 'in_progress' ? 'Not started' : 'Start'}
              </Button>
            )}
            {editable && props.onEdit && (
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => props.onEdit?.(task)}>
                Edit
              </Button>
            )}
            {canDeleteTask(task, viewerId, role) && (
              <Button size="sm" variant="ghost" className="text-coral" disabled={busy} onClick={() => props.onDelete(task)}>
                Delete
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
