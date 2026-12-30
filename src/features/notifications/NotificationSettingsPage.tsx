// src/features/notifications/NotificationSettingsPage.tsx
import { useAuth } from '@/features/auth/AuthProvider';
import { useAsyncData } from '@/lib/useAsyncData';
import { messageOf } from '@/lib/supabaseErrors';
import type { NotificationPreferences } from '@/domain/spaceMappers';
import BackButton from '@/components/BackButton';
import { CheckboxField } from '@/components/Field';
import { Card, Notice, PageHeader } from '@/components/Layout';
import Spinner from '@/components/Spinner';
import { useToast } from '@/components/Toast';
import {
  getEmailPreference,
  getNotificationPreferences,
  saveEmailPreference,
  saveNotificationPreferences,
} from './api';
import PushCard from './PushCard';
import { PUSH_CONFIGURED } from '@/lib/push';

/** Set at build time once the server has an email key, so the switch never promises mail nobody sends. */
const EMAIL_ON = import.meta.env.VITE_EMAIL_NOTIFICATIONS === 'true';

const CATEGORIES: { key: keyof NotificationPreferences; label: string; description: string }[] = [
  { key: 'invites', label: 'Invitations', description: 'A friend request, or a space you’re invited to' },
  { key: 'tasks', label: 'New tasks', description: 'Someone gives you one' },
  { key: 'deadlines', label: 'Reminders', description: 'A task is due or a plan starts within 24 hours' },
  { key: 'events', label: 'Plans', description: 'You’re invited, or something changes' },
  { key: 'polls', label: 'Polls', description: 'A new one opens, or one you voted in closes' },
  { key: 'spaceUpdates', label: 'Space changes', description: 'Your role changes, or a space is deleted' },
];

export default function NotificationSettingsPage() {
  const { session } = useAuth();
  const toast = useToast();
  const prefs = useAsyncData(getNotificationPreferences, [], 'Could not load your notification settings.', 'notices:settings');

  const email = useAsyncData(
    () => (EMAIL_ON ? getEmailPreference() : Promise.resolve(null)),
    [],
    'Could not load your email setting.',
    'notices:email'
  );

  async function toggleEmail() {
    if (!session || typeof email.data !== 'boolean') return;
    const previous = email.data;
    email.setData(!previous);
    try {
      await saveEmailPreference(session.user.id, !previous);
    } catch (caught) {
      email.setData(previous);
      toast(messageOf(caught, 'Could not save that setting.'), 'error');
    }
  }

  async function toggle(key: keyof NotificationPreferences) {
    if (!session || !prefs.data) return;
    const previous = prefs.data;
    const next = { ...previous, [key]: !previous[key] };
    // Optimistic, like the school picker: the switch moves under the finger,
    // and a failed save moves it back and says so.
    prefs.setData(next);
    try {
      await saveNotificationPreferences(session.user.id, next);
    } catch (caught) {
      prefs.setData(previous);
      toast(messageOf(caught, 'Could not save that setting.'), 'error');
    }
  }

  if (prefs.loading && !prefs.data) return <Spinner label="Loading settings" />;

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 pt-2">
      <BackButton to="/notifications" />
      <PageHeader title="Tell me about" />

      {prefs.error && <Notice tone="warning">{prefs.error}</Notice>}

      {prefs.data && (
        <Card className="py-2">
          {CATEGORIES.map((category) => (
            <CheckboxField
              key={category.key}
              className="py-3"
              label={category.label}
              description={category.description}
              checked={prefs.data![category.key]}
              onChange={() => void toggle(category.key)}
            />
          ))}
        </Card>
      )}

      <PushCard />

      {typeof email.data === 'boolean' && (
        <Card className="py-2">
          <CheckboxField
            className="py-3"
            label="Email me instead"
            description="When a notification can’t reach a device, invites, event changes and reminders come by email."
            checked={email.data}
            onChange={() => void toggleEmail()}
          />
        </Card>
      )}

      <p className="text-sm text-muted">
        {PUSH_CONFIGURED || EMAIL_ON
          ? 'Everything you leave on also shows up in the app. Reminders are held overnight and arrive after 8 AM.'
          : 'These show up in the app only, so reminders appear the next time you open it.'}
      </p>
    </main>
  );
}
