// src/features/notifications/NotificationsPage.tsx
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { nowMs } from '@/lib/pretend';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { relativeTime } from '@/domain/relativeTime';
import type { AppNotification, NotificationKind } from '@/domain/spaceMappers';
import EmptyState from '@/components/EmptyState';
import Icon, { type IconName } from '@/components/Icon';
import Spinner from '@/components/Spinner';
import { Notice, PageHeader } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { useNotifications } from './NotificationsProvider';
import { dismissNotification, listNotifications, markReadUpTo } from './api';

/** Full literal classes, never interpolated: see src/domain/color.ts. */
const LOOKS: Record<NotificationKind | 'friend_request' | 'friend_accepted', { icon: IconName; fill: string }> = {
  space_invite: { icon: 'users', fill: 'bg-mint' },
  space_update: { icon: 'users', fill: 'bg-peri' },
  task_assigned: { icon: 'tasks', fill: 'bg-butter' },
  task_due: { icon: 'tasks', fill: 'bg-coral' },
  event_invite: { icon: 'calendar', fill: 'bg-lilac' },
  event_changed: { icon: 'calendar', fill: 'bg-peach' },
  event_reminder: { icon: 'clock', fill: 'bg-lilac' },
  poll_open: { icon: 'poll', fill: 'bg-azure' },
  poll_closed: { icon: 'poll', fill: 'bg-azure' },
  friend_request: { icon: 'friends', fill: 'bg-pink' },
  friend_accepted: { icon: 'friends', fill: 'bg-pink' },
};

/**
 * Opening this is reading it: the number on the bell goes, and what was new keeps
 * its colour until the next visit.
 */
export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { unread, refresh, seen } = useNotifications();
  const list = useAsyncData(listNotifications, [], 'Could not load your notifications.', 'notices:list');
  const items = list.data ?? [];
  /** Unread when this was opened, or arrived since. */
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const newest = items.find((n) => !n.readAt && !fresh.has(n.id));

  useEffect(seen, [seen]);

  useEffect(() => {
    if (!newest) return;
    setFresh((current) => new Set([...current, ...items.filter((n) => !n.readAt).map((n) => n.id)]));
    // After a failure the bell says so again, and the next visit tries again.
    void markReadUpTo(newest.createdAt)
      .then(() => list.reload(), () => {})
      .then(refresh);
  }, [newest?.id]);

  // One that arrives while this is open.
  const { reload } = list;
  useEffect(() => {
    if (unread > 0) void reload();
  }, [unread, reload]);

  async function dismiss(notification: AppNotification) {
    const previous = list.data;
    list.setData((current) => (current ?? []).filter((n) => n.id !== notification.id));
    try {
      await dismissNotification(notification.id);
      await refresh();
    } catch (caught) {
      list.setData(previous ?? []);
      toast(messageOf(caught, 'Could not dismiss that.'), 'error');
    }
  }

  if (list.loading && !list.data) return <Spinner label="Loading notifications" />;

  const now = nowMs();

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-2">
      <PageHeader
        title="Notifications"
        actions={
          <Link
            to="/settings/notifications"
            aria-label="Notification settings"
            title="Notification settings"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface text-ink active:bg-raised"
          >
            <Icon name="settings" className="h-5 w-5" />
          </Link>
        }
      />

      {list.error && <Notice tone="warning">{list.error}</Notice>}

      {items.length === 0 && !list.error ? (
        <EmptyState level={2} className="mx-0 mt-0" title="All caught up" body="Friend requests, plans, polls and tasks show up here." />
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((notification) => {
            const isNew = !notification.readAt || fresh.has(notification.id);
            const { icon, fill } = LOOKS[notification.kind] ?? LOOKS.space_update;
            return (
              <li key={notification.id} className="flex items-stretch rounded-xl bg-surface">
                <button
                  type="button"
                  onClick={() => notification.link && navigate(notification.link)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-3 pl-3 text-left active:bg-raised"
                >
                  {/* Colour is on for new and off for read. */}
                  <span
                    aria-hidden
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${isNew ? `${fill} text-night` : 'bg-raised text-muted'}`}
                  >
                    <Icon name={icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-base font-medium leading-snug ${isNew ? '' : 'text-muted'}`}>
                      {isNew && <span className="sr-only">New: </span>}
                      {notification.title}
                    </span>
                    {notification.body && <span className="block text-sm text-muted">{notification.body}</span>}
                    <span className="block text-sm text-faint">{relativeTime(Date.parse(notification.createdAt), now)}</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void dismiss(notification)}
                  aria-label={`Dismiss: ${notification.title}`}
                  className="flex min-w-touch items-center justify-center rounded-xl text-faint active:bg-raised"
                >
                  <Icon name="x" className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
