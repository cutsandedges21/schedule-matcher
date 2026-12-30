// src/features/notifications/NotificationsPage.tsx
import { Link, useNavigate } from 'react-router-dom';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import { relativeTime } from '@/domain/relativeTime';
import type { AppNotification, NotificationKind } from '@/domain/spaceMappers';
import Button from '@/components/Button';
import EmptyState from '@/components/EmptyState';
import Icon, { type IconName } from '@/components/Icon';
import Spinner from '@/components/Spinner';
import { Notice, PageHeader } from '@/components/Layout';
import { useToast } from '@/components/Toast';
import { useNotifications } from './NotificationsProvider';
import { dismissNotification, listNotifications, markAllRead, markRead } from './api';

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

export default function NotificationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { refresh } = useNotifications();
  const list = useAsyncData(listNotifications, [], 'Could not load your notifications.', 'notices:list');
  const items = list.data ?? [];
  const unreadIds = items.filter((n) => !n.readAt).map((n) => n.id);

  async function open(notification: AppNotification) {
    if (!notification.readAt) {
      list.setData((current) =>
        (current ?? []).map((n) => (n.id === notification.id ? { ...n, readAt: new Date().toISOString() } : n))
      );
      // Navigation should not wait on this; a failure only leaves it unread.
      void markRead([notification.id]).then(refresh, () => {});
    }
    if (notification.link) navigate(notification.link);
  }

  async function readAll() {
    const previous = list.data;
    const now = new Date().toISOString();
    list.setData((current) => (current ?? []).map((n) => (n.readAt ? n : { ...n, readAt: now })));
    try {
      await markAllRead();
      await refresh();
    } catch (caught) {
      list.setData(previous ?? []);
      toast(messageOf(caught, 'Could not mark everything as read.'), 'error');
    }
  }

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

  const now = Date.now();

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
            const unread = !notification.readAt;
            const { icon, fill } = LOOKS[notification.kind] ?? LOOKS.space_update;
            return (
              <li key={notification.id} className="flex items-stretch rounded-xl bg-surface">
                <button
                  type="button"
                  onClick={() => void open(notification)}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-xl py-3 pl-3 text-left active:bg-raised"
                >
                  {/* Colour is on for unread and off for read. */}
                  <span
                    aria-hidden
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${unread ? `${fill} text-night` : 'bg-raised text-muted'}`}
                  >
                    <Icon name={icon} className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-base font-medium leading-snug ${unread ? '' : 'text-muted'}`}>
                      {unread && <span className="sr-only">Unread: </span>}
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

      {unreadIds.length > 0 && (
        <Button size="sm" variant="ghost" className="self-center" onClick={() => void readAll()}>
          Mark all read
        </Button>
      )}
    </main>
  );
}
