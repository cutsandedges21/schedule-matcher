// src/features/tour/steps.ts
//
// The tutorial, stop by stop. Each one names a page, the part of it to light up
// and what to say about it. The page is the real one, showing the example week.
import { newEventPath, planPath } from '@/domain/plan';
import { zonedToEpoch } from '@/domain/zonedTime';
import { PUSH_CONFIGURED } from '@/lib/push';
import { EVENTS, FRIENDS, POLL, SPACES, type ExampleWeek } from './exampleWeek';

export type PartId = 'home' | 'schedule' | 'friends' | 'compare' | 'plan' | 'spaces' | 'notifications' | 'settings';

export const PARTS: readonly { id: PartId; label: string }[] = [
  { id: 'home', label: 'Home' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'friends', label: 'Friends' },
  { id: 'compare', label: 'Compare' },
  { id: 'plan', label: 'Plan' },
  { id: 'spaces', label: 'Spaces' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'settings', label: 'Settings' },
];

export interface Step {
  id: string;
  part: PartId;
  path: string;
  /** What to light up, as CSS selectors. With more than one, the light covers them all. */
  target: string | readonly string[];
  title: string;
  /** Between two stars, `**Edit**`, is bold: something to tap, called what it is called on the screen. */
  body: string;
  /** Tapped first, for what only shows once something is opened. */
  press?: string;
  /** Shown as it looks before the first login to Omnivox. */
  beforeLogin?: true;
}

/** Below this the app is laid out for a phone, with its bar at the bottom. */
export const WIDE = '(min-width: 1024px)';

const tour = (name: string) => `[data-tour="${name}"]`;

/** `courseList` is the college whose course list the page for adding classes offers: "Dawson". */
export function tourSteps(
  week: Pick<ExampleWeek, 'date' | 'zone' | 'omnivox' | 'collegeDates'>,
  wide: boolean,
  courseList: string | null = null
): Step[] {
  const { omnivox } = week;
  const space = `/spaces/${SPACES.calc}`;
  const plan = planPath({
    usernames: ['maya_k', 'theo_b'],
    weekday: 2,
    date: week.date,
    window: { start: 14 * 60 + 30, end: 18 * 60 },
  });
  const from = zonedToEpoch(week.date, 15 * 60, week.zone);
  const newPlan = newEventPath(null, { start: from, end: from + 60 * 60_000, title: 'Study session', invite: [FRIENDS.maya, FRIENDS.theo] });

  const list: (Step | false)[] = [
    // ------------------------------------------------------------------ Home
    {
      id: 'now',
      part: 'home',
      path: '/',
      target: [tour('now'), 'main a[href="/compare"]'],
      title: 'Are you free right now?',
      body: 'Green means free, and until when. In class, it says which one and where. **Who’s free?** under it shows which friends are free too.',
    },
    {
      id: 'today',
      part: 'home',
      path: '/',
      target: tour('today'),
      title: 'Your day, in order',
      body: 'Classes and plans for today. The ones that are over get crossed out.',
    },
    omnivox && {
      id: 'omnivox-login',
      part: 'home',
      path: '/',
      beforeLogin: true,
      target: 'main a[href="/coursework/connect"]',
      title: 'Log in to Omnivox',
      body: 'One login brings in your classes, your tests and everything that’s due. Here’s what it opens.',
    },
    omnivox && {
      id: 'omnivox-connect',
      part: 'home',
      path: '/coursework/connect',
      beforeLogin: true,
      target: [tour('omnivox-agree'), 'main button.w-full'],
      title: 'What is read',
      body: 'Your classes, dates and college events. Your password is used once and never saved, and your grades and messages are never opened.',
    },
    omnivox && {
      id: 'due-soon',
      part: 'home',
      path: '/',
      target: tour('due-soon'),
      title: 'Tests and due dates',
      body: 'Once you’ve logged in, the next few show up here. Tap one for the whole list.',
    },
    {
      id: 'waiting',
      part: 'home',
      path: '/',
      target: tour('waiting'),
      title: 'What needs an answer',
      body: 'Friend requests, plans to reply to, polls, and tasks due soon. Tap one to deal with it.',
    },
    {
      id: 'coming-up',
      part: 'home',
      path: '/',
      target: [tour('coming-up'), 'main a[href="/calendar"]', 'main a[href="/tasks"]'],
      title: 'What’s next',
      body: omnivox
        ? 'Your plans for the week. **Calendar** adds your due dates, and **Tasks** has everything you took on. Here’s what’s inside.'
        : 'Your plans for the week. **Calendar** has the rest, and **Tasks** has everything you took on. Here’s what’s inside.',
    },
    {
      id: 'calendar-month',
      part: 'home',
      path: '/calendar',
      target: tour('month'),
      title: 'Your calendar',
      body: `A plan has its space’s colour, and a lime day is a day off. ${
        week.collegeDates.length > 0 ? 'Your college’s deadlines and exam days show up by themselves. ' : ''
      }Tap any day, or read the list.`,
    },
    {
      id: 'tasks',
      part: 'home',
      path: '/tasks',
      target: ['main [aria-label="Which tasks"]', 'main ul'],
      title: 'Tick things off',
      body: 'This is from every space. Tap the **circle** when something is done, and it moves to **Done**.',
    },
    {
      id: 'bar',
      part: 'home',
      path: '/',
      target: wide ? 'nav[aria-label="Main"]' : 'nav[aria-label="Main"] ul',
      title: 'Getting around',
      body: wide
        ? 'Every part of the app is up here, on every page. Your own picture is **Settings**. A number means something new.'
        : 'These four are always down here. **Friends**, **notifications** and **Settings** are at the top. A number means something new.',
    },

    // -------------------------------------------------------------- Schedule
    {
      id: 'timetable',
      part: 'schedule',
      path: '/schedule',
      target: wide ? [`${tour('day-names')} p`, tour('timetable')] : [`${tour('day-or-week')} > *`, tour('day-chips'), tour('timetable')],
      title: 'Your classes',
      body: wide
        ? 'Every class has its own colour, and it’s the same one on your friends’ phones. The line is the current time.'
        : 'Every class has its own colour, the same one your friends see. The line is the current time. Up top, switch to another **day** or the whole **week**.',
    },
    {
      id: 'class',
      part: 'schedule',
      path: '/schedule',
      press: '[data-class-block]',
      target: 'section[aria-label$=" details"]',
      title: 'Tap a class',
      body: 'Its room, its times and who teaches it.',
    },
    {
      id: 'edit',
      part: 'schedule',
      path: '/schedule',
      target: 'main > header button',
      title: 'Fix a mistake',
      body: '**Edit** lets you change a time, a room or a name, or add a missing class.',
    },
    {
      id: 'new-schedule',
      part: 'schedule',
      path: '/schedule',
      target: [...(omnivox ? ['main a[href="/coursework/connect"]'] : []), 'main a[href="/upload"]', 'main a[href="/schedule/availability"]'],
      title: 'New term, new schedule',
      body: omnivox
        ? '**Update from Omnivox** logs you in again, and you check what changed before it’s saved. Or **use a screenshot instead**. You’ll see **Breaks and hours** later, with Settings.'
        : 'Old classes go away when the semester ends. **New schedule** takes a screenshot of the next ones. **Breaks and hours** comes later, with Settings.',
    },
    {
      id: 'upload',
      part: 'schedule',
      path: '/upload',
      target: ['main button.rounded-3xl', 'main button.w-full'],
      title: 'Adding your classes',
      body: `Screenshot your schedule in Omnivox and choose it here. It’s read right on your device and ${
        courseList
          ? `stays there. Or **pick them from ${courseList}’s course list** and just tap your section.`
          : 'the picture stays there. You check it, done. Or **type them in instead**.'
      }`,
    },
    omnivox &&
      !wide && {
        id: 'due-dates-tab',
        part: 'schedule',
        path: '/schedule',
        target: 'nav[aria-label="Main"] .nav-reel',
        title: 'This tab has two sides',
        body: 'Swipe it up or down and **Schedule** turns into **Due dates**. Swipe or tap to come back.',
      },
    omnivox && {
      id: 'due-dates-update',
      part: 'schedule',
      path: '/coursework',
      target: [tour('omnivox-update'), 'main [aria-label="What to show"]', 'main details'],
      title: 'Once a week is enough',
      body: 'Teachers keep adding things, so this counts down to your next login. Under it, pick what shows. **Previous** has the last two weeks.',
    },
    omnivox && {
      id: 'due-dates',
      part: 'schedule',
      path: '/coursework',
      target: tour('due-this-week'),
      title: 'Due dates, by week',
      body: 'The soonest comes first. Tap one to read all of it or mark it done.',
    },
    omnivox && {
      id: 'omnivox-remove',
      part: 'schedule',
      path: '/coursework',
      target: tour('omnivox-remove'),
      title: 'Changed your mind?',
      body: '**Remove my Omnivox data** deletes everything that came from there. Nothing changes in Omnivox.',
    },

    // --------------------------------------------------------------- Friends
    {
      id: 'friends-link',
      part: 'friends',
      path: '/friends',
      target: wide ? 'nav[aria-label="Main"] a[href="/friends"]' : 'nav[aria-label="Account"] a[href="/friends"]',
      title: 'Where your friends are',
      body: wide ? 'Friends is in the bar at the top of every page.' : 'The two people at the top of every page.',
    },
    {
      id: 'requests',
      part: 'friends',
      path: '/friends',
      target: 'section[aria-label="Friend requests"]',
      title: 'Friend requests',
      body: '**Accept**, and you see each other’s schedules. The **X** turns it down.',
    },
    {
      id: 'invite-link',
      part: 'friends',
      path: '/friends',
      target: `${tour('add-friends')} > button`,
      title: 'Add a whole group chat',
      body: '**Send your invite link** anywhere. Whoever opens it can add you, even if they’re new here.',
    },
    {
      id: 'search',
      part: 'friends',
      path: '/friends',
      target: `${tour('add-friends')} > section`,
      title: 'Or look someone up',
      body: 'Type a name or a username, then tap **Add**.',
    },
    {
      id: 'friend-card',
      part: 'friends',
      path: '/friends',
      target: `${tour('friends')} > li`,
      title: 'Each friend has a card',
      body: 'Their name opens their schedule. **Compare** lines it up with yours.',
    },
    {
      id: 'friend-week',
      part: 'friends',
      path: '/u/maya_k',
      target: ['main > header', tour('timetable')],
      title: 'A friend’s schedule',
      body: 'The same view as your own, so you know where they are.',
    },
    {
      id: 'remove-friend',
      part: 'friends',
      path: '/u/maya_k',
      target: tour('remove-friend'),
      title: 'Removing a friend',
      body: 'You both stop seeing each other’s schedules. You can send a new request any time.',
    },

    // --------------------------------------------------------------- Compare
    {
      id: 'right-now',
      part: 'compare',
      path: '/compare',
      target: tour('right-now'),
      title: 'Everyone, right now',
      body: 'Free friends come first, with how long they have. Tap one to compare your weeks.',
    },
    {
      id: 'faces',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('faces'),
      title: 'Compare up to five',
      body: 'Tap a **face** to add someone or take them out. The green tag means free right now.',
    },
    {
      id: 'week-strip',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('week-strip'),
      title: 'Your week together',
      body: 'Green is when all of you are free. Tap a **day** to look closer.',
    },
    {
      id: 'free-times',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('free-times'),
      title: 'The times that work',
      body: 'Every gap you share that day. **Plan** turns one into something real.',
    },
    {
      id: 'where-to-meet',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('where-to-meet'),
      title: 'Somewhere to go',
      body: 'Places near your college. They pay to be here, so each one says Sponsored.',
    },
    {
      id: 'everyones-day',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('everyones-day'),
      title: 'Side by side',
      body: 'Everyone’s day next to yours. Tap a class for its time and room.',
    },
    {
      id: 'together',
      part: 'compare',
      path: '/compare?with=maya_k,theo_b',
      target: tour('together'),
      title: 'Classes you share',
      body: 'Any class you take together shows up here.',
    },

    // ------------------------------------------------------------------ Plan
    {
      id: 'plan-window',
      part: 'plan',
      path: plan,
      target: tour('plan-window'),
      title: 'Making a plan',
      body: 'Tap **Plan** on a free time and you land here, with the day and the people filled in.',
    },
    {
      id: 'plan-name',
      part: 'plan',
      path: plan,
      target: [tour('plan-name'), tour('plan-time')],
      title: 'What, when, how long',
      body: 'Give it a name, then pick a start and a length that fit the gap.',
    },
    {
      id: 'plan-space',
      part: 'plan',
      path: plan,
      target: tour('plan-space'),
      title: 'A space is optional',
      body: 'Leave it out and only the people in the plan see it. Pick one, or start a new one, and the plan goes in there.',
    },
    {
      id: 'event-form',
      part: 'plan',
      path: newPlan,
      target: 'main form',
      title: 'Last details',
      body: 'Check the time and add a place, so nobody has to ask.',
    },
    {
      id: 'event-people',
      part: 'plan',
      path: newPlan,
      target: [tour('event-people'), 'main form details', 'main form button[type="submit"]'],
      title: 'Who to invite',
      body: 'Tap a **face** to add or leave out. **More options** has a link, notes and a weekly repeat.',
    },
    {
      id: 'answer',
      part: 'plan',
      path: `${space}/events/${EVENTS.practice}`,
      target: tour('answer'),
      title: 'Are you coming?',
      body: 'Everyone invited gets asked. You can change your answer later.',
    },
    {
      id: 'going',
      part: 'plan',
      path: `${space}/events/${EVENTS.practice}`,
      target: tour('going'),
      title: 'Who’s going',
      body: 'Everyone’s answer, and who planned it.',
    },
    {
      id: 'change-event',
      part: 'plan',
      path: `${space}/events/${EVENTS.practice}`,
      target: tour('change-event'),
      title: 'When plans change',
      body: '**Edit** it, **cancel** it, or **add a task** for it. The people invited are told.',
    },

    // ---------------------------------------------------------------- Spaces
    {
      id: 'spaces',
      part: 'spaces',
      path: '/spaces',
      target: tour('spaces'),
      title: 'A space is a group',
      body: 'For a class, a project, a club or your roommates. The **star** keeps one at the front, and the lock means people need an invite.',
    },
    {
      id: 'public',
      part: 'spaces',
      path: '/spaces?show=public',
      target: `${tour('public-spaces')} > li`,
      title: 'Public spaces',
      body: 'Any student can join these. You see when they meet next and if you’re free. The **flag** reports a bad one.',
    },
    {
      id: 'space-form',
      part: 'spaces',
      path: '/spaces/new',
      target: 'main form',
      title: 'Start your own',
      body: 'Name it, choose **private** or **public**, and say what kind it is. Got an invite link instead? Open it, or paste it under your spaces.',
    },
    {
      id: 'space-tiles',
      part: 'spaces',
      path: space,
      target: tour('space-tiles'),
      title: 'Six things in every space',
      body: 'Each square says what’s waiting inside. **Calendar** has only this group’s plans. Below are the next ones, and who did what lately.',
    },
    {
      id: 'found-times',
      part: 'spaces',
      path: `${space}/availability`,
      press: 'main form button[type="submit"]',
      target: tour('found-times'),
      title: 'Find a time',
      body: 'Say when, how long and who, and it checks everyone’s schedule. Green works for everyone. **Plan** one, or **let the group vote** on a few.',
    },
    {
      id: 'space-tasks',
      part: 'spaces',
      path: `${space}/tasks`,
      target: ['main [aria-label="Which tasks"]', 'main section[aria-label="Integration lab"]'],
      title: 'Tasks for the group',
      body: 'Say what, who and by when. Split a big one into parts, and the bar shows how far along you are. The **circle** marks it done.',
    },
    {
      id: 'vote',
      part: 'spaces',
      path: `${space}/polls/${POLL}`,
      target: tour('poll-options'),
      title: 'Ask the group',
      body: 'Start a poll about anything, or about which time works. Tap your pick. The faces show who chose what, unless it’s anonymous.',
    },
    {
      id: 'links',
      part: 'spaces',
      path: `${space}/resources`,
      target: [tour('add-link'), `${tour('links')} > li`],
      title: 'Resources',
      body: 'Notes, slides, shared docs. **Upload a file** or **save a link**, and nobody has to ask for it again. Everyone in the space can open them.',
    },
    {
      id: 'invite-people',
      part: 'spaces',
      path: `${space}/members`,
      target: [tour('members'), tour('invite-people')],
      title: 'Who’s in it',
      body: 'Search for someone, or **share** a link that shows the space before they sign in. The owner can tap a **person** to make them an admin or remove them.',
    },
    {
      id: 'what-they-see',
      part: 'spaces',
      path: `${space}/settings`,
      target: tour('what-they-see'),
      title: 'What they see of you',
      body: '**Free/busy only** says when you’re busy. **Full details** adds your class names. Each space has its own setting. Its name, who can join and leaving are here too.',
    },

    // --------------------------------------------------------- Notifications
    {
      id: 'bell',
      part: 'notifications',
      path: '/notifications',
      target: `nav[aria-label="${wide ? 'Main' : 'Account'}"] a[href="/notifications"]`,
      title: 'The bell',
      body: 'It’s at the top of every page. A red number means something new.',
    },
    {
      id: 'notices',
      part: 'notifications',
      path: '/notifications',
      target: 'main ul',
      title: 'What happened',
      body: 'Coloured ones are new. Tap one to go to it, or clear it with the **X**.',
    },
    {
      id: 'notice-settings',
      part: 'notifications',
      path: '/notifications',
      target: 'main a[href="/settings/notifications"]',
      title: 'Too many?',
      body: 'This is where you choose what we tell you about.',
    },
    {
      id: 'categories',
      part: 'notifications',
      path: '/settings/notifications',
      target: 'main > header + div',
      title: 'Pick what matters',
      body: 'Untick anything you don’t want to hear about.',
    },
    PUSH_CONFIGURED && {
      id: 'push',
      part: 'notifications',
      path: '/settings/notifications',
      target: 'main > header + div + div',
      title: 'Even when the app is closed',
      body: '**Turn on** notifications for this device here. On iPhone the app has to be on your home screen first.',
    },

    // -------------------------------------------------------------- Settings
    {
      id: 'settings-link',
      part: 'settings',
      path: '/settings',
      target: `nav[aria-label="${wide ? 'Main' : 'Account'}"] a[href="/settings"]`,
      title: 'Settings is your picture',
      body: 'Tap your own face at the top of any page to get here.',
    },
    {
      id: 'photo',
      part: 'settings',
      path: '/settings',
      target: [tour('me'), tour('settings-pages')],
      title: 'Your photo',
      body: 'Tap the **circle** to add one. Your friends see it everywhere. You’ve been to **Notifications**, and the other two pages are next.',
    },
    {
      id: 'term',
      part: 'settings',
      path: '/schedule/availability',
      target: tour('term'),
      title: 'Your term',
      body: 'Your college fills in the dates. Tap **I’m on break** and your classes stop counting as busy.',
    },
    {
      id: 'just-once',
      part: 'settings',
      path: '/schedule/availability',
      target: tour('just-once'),
      title: 'Just this once',
      body: 'A dentist visit or a cancelled class. **Add** it and only that day changes.',
    },
    {
      id: 'hours',
      part: 'settings',
      path: '/schedule/availability',
      target: tour('hours'),
      title: 'Hours you like',
      body: 'A group can still land on a time outside these. It just goes lower on their list.',
    },
    {
      id: 'friend-card-settings',
      part: 'settings',
      path: '/settings/customization',
      target: ['main > header + *', 'main fieldset'],
      title: 'Your friend card',
      body: 'This is you on your friends’ lists. Pick a **banner** and it changes right away.',
    },
    {
      id: 'college',
      part: 'settings',
      path: '/settings',
      target: tour('college'),
      title: 'Your college',
      body: 'It fills in your term and your days off.',
    },
    {
      id: 'theme',
      part: 'settings',
      path: '/settings',
      target: [tour('theme'), tour('app-icon')],
      title: 'How it looks',
      body: '**Dark**, **light**, or a **colour** for each page. It changes as soon as you tap. Under it is the icon for your home screen.',
    },
    {
      id: 'sign-out',
      part: 'settings',
      path: '/settings',
      target: [tour('replay'), tour('fine-print'), tour('sign-out'), tour('delete-account')],
      title: 'This tour, and leaving',
      body: '**Show me around** starts this again. Privacy and terms are under it. **Sign out** is for this device. **Delete my account** is for good.',
    },
    {
      id: 'settings-bar',
      part: 'settings',
      path: '/settings',
      target: 'nav[aria-label="Main"] ul',
      title: 'This bar changes here',
      body: '**Home** takes you back. Friends scan **My code** to add you. Then our **Instagram**, and a way to show us your support and keep the app free for everyone.',
    },
  ];
  return list.filter((step): step is Step => step !== false);
}
