// src/features/ahead.ts
//
// Fetches what the main screens open with, before they are opened, so even the
// first visit has something to show. Each line asks exactly what the screen
// itself will ask, under the same key.
import { getMyAvailability } from '@/features/availability/api';
import { groupKey, loadGroupSchedules } from '@/features/compare/useGroupSchedules';
import { collegeTermsKey, keepsCourseList } from '@/features/courses/useCourseList';
import { loadCoursework } from '@/features/coursework/api';
import { listMyEvents, listSpaceEvents } from '@/features/events/api';
import { friendScheduleKey, type FriendSchedule } from '@/features/friends/friendSchedule';
import { loadFriends } from '@/features/friends/useFriends';
import { getNotificationPreferences, listNotifications } from '@/features/notifications/api';
import { listPolls, myVotedPollIds } from '@/features/polls/api';
import { listResources } from '@/features/resources/api';
import { loadSchedule } from '@/features/schedule/useSchedule';
import { schoolWeekDates } from '@/features/schedule/useSchoolWeek';
import { listCollegeDates, listMyClassDays, listSchoolTerms, loadClassCalendar } from '@/features/school/api';
import { classCalendarDates } from '@/features/school/useClassCalendar';
import { loadMyTerms, myTermsKey } from '@/features/school/useMyTerms';
import { loadTerm } from '@/features/school/TermSection';
import { listActivity, listMyInvitations, listMySpaces, listPublicSpaces } from '@/features/spaces/api';
import { loadSpace } from '@/features/spaces/SpaceLayout';
import { listSponsors } from '@/features/sponsors/api';
import { listSpaceTasks } from '@/features/tasks/api';
import { addMonths, monthDays, monthOf } from '@/domain/month';
import { campusFor } from '@/domain/sponsors';
import { TIME_ZONE, todayIn, zonedToEpoch } from '@/domain/zonedTime';
import { nowMs } from '@/lib/pretend';
import { askedNow, recall, remember, type RememberedKey } from '@/lib/remembered';

/** A student in more spaces than this waits a moment for the others. */
const SPACES_AHEAD = 4;
const DAY = 86_400_000;

type Ahead = <T>(key: RememberedKey, load: () => Promise<T>) => Promise<T | undefined>;

/**
 * What is remembered already, or the answer. Undefined when it failed: the screen will ask again and say so.
 * Undefined too once `left` says nobody is waiting any more, which ends every list below.
 */
const aheadUnless = (left: () => boolean): Ahead => async <T>(key: RememberedKey, load: () => Promise<T>) => {
  if (left()) return undefined;
  const known = recall<T>(key);
  if (known !== undefined) return known;
  const asked = askedNow();
  try {
    const answer = await load();
    if (left()) return undefined;
    // The screen itself may have been opened, and answered, in the meantime.
    if (recall(key) === undefined) remember(key, answer, asked);
    return answer;
  } catch {
    return undefined;
  }
};

async function friendsAhead(ahead: Ahead, userId: string): Promise<void> {
  const mine = await ahead('friends:mine', () => loadFriends(userId));
  // The official account is everyone's friend and has no classes.
  const friends = (mine?.friends ?? []).filter((f) => !f.pinned);
  if (friends.length === 0) return;
  const ids = [userId, ...friends.map((f) => f.id)];
  const asked = askedNow();
  const byUser = await ahead(groupKey(ids), () => loadGroupSchedules(ids));
  if (!byUser) return;
  for (const profile of friends) {
    const key = friendScheduleKey(profile.username);
    const schedule: FriendSchedule = { status: 'ready', profile, classes: byUser[profile.id] ?? [] };
    if (recall(key) === undefined) remember(key, schedule, asked);
  }
}

async function calendarAhead(ahead: Ahead, userId: string, school: string | null): Promise<void> {
  const zone = TIME_ZONE;
  const today = todayIn(zone, nowMs());
  const week = schoolWeekDates(today);
  const everyone = classCalendarDates(today);
  const month = monthOf(today);
  const days = monthDays(month);
  await ahead(myTermsKey(school, today), () => loadMyTerms(userId, school, today));
  await ahead(`calendar:${school}:${week.from}:${week.to}`, () => listMyClassDays(week.from, week.to));
  await ahead(`calendar:everyone:${school}:${everyone.from}`, () => loadClassCalendar(school, everyone.from, everyone.to));
  await ahead(`calendar:${school}:${month}`, () => listMyClassDays(days[0], days[days.length - 1]));
  await ahead(`calendar:dates:${school}:${month}`, () => listCollegeDates(school, days[0], days[days.length - 1]));
  await ahead(`events:mine:${month}`, () =>
    listMyEvents(
      new Date(zonedToEpoch(month, 0, zone)).toISOString(),
      new Date(zonedToEpoch(addMonths(month, 1), 0, zone)).toISOString()
    )
  );
  await ahead(`classes:${userId}`, () => loadSchedule(userId));
  await ahead('coursework:mine', loadCoursework);
  await ahead(`calendar:term:${school}:${today}`, () => loadTerm(userId, school, today));
  if (keepsCourseList(school)) await ahead(collegeTermsKey(school), () => listSchoolTerms(school));
  await ahead('availability:mine', () => getMyAvailability(userId));
}

async function spacesAhead(ahead: Ahead, school: string | null): Promise<void> {
  const spaces = await ahead('spaces:mine', listMySpaces);
  await ahead('spaces:invitations', listMyInvitations);
  await ahead('spaces:public', listPublicSpaces);
  await ahead('polls:voted', myVotedPollIds);
  const campus = campusFor([school]);
  await ahead(`sponsors:${campus}`, () => listSponsors(campus));
  await ahead('notices:list', listNotifications);
  await ahead('notices:settings', getNotificationPreferences);
  for (const space of (spaces ?? []).slice(0, SPACES_AHEAD)) {
    const zone = TIME_ZONE;
    const month = monthOf(todayIn(zone, nowMs()));
    await ahead(`spaces:one:${space.id}`, () => loadSpace(space.id));
    await Promise.all([
      ahead(`events:${space.id}:next`, () => {
        const now = nowMs();
        return listSpaceEvents(space.id, new Date(now).toISOString(), new Date(now + 30 * DAY).toISOString());
      }),
      ahead(`events:${space.id}:${month}`, () =>
        listSpaceEvents(
          space.id,
          new Date(zonedToEpoch(month, 0, zone)).toISOString(),
          new Date(zonedToEpoch(addMonths(month, 1), 0, zone)).toISOString()
        )
      ),
      ahead(`polls:${space.id}`, () => listPolls(space.id)),
      ahead(`tasks:${space.id}`, () => listSpaceTasks(space.id)),
      ahead(`links:${space.id}`, () => listResources(space.id)),
      ahead(`activity:${space.id}`, () => listActivity([space.id], 5)),
    ]);
  }
}

export async function fetchScreens(userId: string, school: string | null, left: () => boolean): Promise<void> {
  const ahead = aheadUnless(left);
  await Promise.all([friendsAhead(ahead, userId), calendarAhead(ahead, userId, school), spacesAhead(ahead, school)]);
}
