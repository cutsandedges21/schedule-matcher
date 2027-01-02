import { Suspense, useLayoutEffect, type ReactNode } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazyPage } from '@/lib/lazyPage';
import { showColourPage } from '@/lib/theme';
import { AuthProvider } from '@/features/auth/AuthProvider';
import RequireAuth from '@/features/auth/RequireAuth';
import AppShell from '@/components/AppShell';
import FetchAhead from '@/components/FetchAhead';
import ScrollToTop from '@/components/ScrollToTop';
import SmoothRouter from '@/components/SmoothRouter';
import Spinner from '@/components/Spinner';
import { ToastProvider } from '@/components/Toast';
import { ConfirmProvider } from '@/components/ConfirmDialog';
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider';
import { TourHost } from '@/features/tour/TourHost';
import LoginPage from '@/features/auth/LoginPage';
import HomePage from '@/features/home/HomePage';
import SchedulePage from '@/features/schedule/SchedulePage';
import NotFoundPage from '@/features/error/NotFoundPage';
// Eager, unlike the lazy routes below: /wifi is the first paint for every
// poster scan, and a lazy chunk costs a network round trip at exactly the
// moment it hurts most. Static JSX with no images, so it barely moves the
// main bundle.
import WifiPage from '@/features/marketing/WifiPage';

const OnboardingPage = lazyPage(() => import('@/features/auth/OnboardingPage'));
const SettingsPage = lazyPage(() => import('@/features/auth/SettingsPage'));
const CustomizationPage = lazyPage(() => import('@/features/auth/CustomizationPage'));
const UploadPage = lazyPage(() => import('@/features/upload/UploadPage'));
const FriendsPage = lazyPage(() => import('@/features/friends/FriendsPage'));
const FriendSchedulePage = lazyPage(() => import('@/features/friends/FriendSchedulePage'));
const InvitePage = lazyPage(() => import('@/features/friends/InvitePage'));
const ComparePage = lazyPage(() => import('@/features/compare/ComparePage'));
const PlanPage = lazyPage(() => import('@/features/compare/PlanPage'));
const IconPage = lazyPage(() => import('@/features/appIcon/IconPage'));
const PrivacyPage = lazyPage(() => import('@/features/legal/PrivacyPage'));
const TermsPage = lazyPage(() => import('@/features/legal/TermsPage'));
const SpacesPage = lazyPage(() => import('@/features/spaces/SpacesPage'));
const CreateSpacePage = lazyPage(() => import('@/features/spaces/CreateSpacePage'));
const JoinSpacePage = lazyPage(() => import('@/features/spaces/JoinSpacePage'));
const SpaceLayout = lazyPage(() => import('@/features/spaces/SpaceLayout'));
const SpaceOverviewPage = lazyPage(() => import('@/features/spaces/SpaceOverviewPage'));
const SpaceMembersPage = lazyPage(() => import('@/features/spaces/SpaceMembersPage'));
const SpaceSettingsPage = lazyPage(() => import('@/features/spaces/SpaceSettingsPage'));
const NotificationsPage = lazyPage(() => import('@/features/notifications/NotificationsPage'));
const NotificationSettingsPage = lazyPage(() => import('@/features/notifications/NotificationSettingsPage'));
const AvailabilitySettingsPage = lazyPage(() => import('@/features/availability/AvailabilitySettingsPage'));
const FindTimePage = lazyPage(() => import('@/features/availability/FindTimePage'));
const SpaceCalendarPage = lazyPage(() => import('@/features/calendar/SpaceCalendarPage'));
const CalendarPage = lazyPage(() => import('@/features/calendar/CalendarPage'));
const EventFormPage = lazyPage(() => import('@/features/events/EventFormPage'));
const EventDetailPage = lazyPage(() => import('@/features/events/EventDetailPage'));
const PlanFormPage = lazyPage(() => import('@/features/events/PlanFormPage'));
const PlanDetailPage = lazyPage(() => import('@/features/events/PlanDetailPage'));
const SpaceTasksPage = lazyPage(() => import('@/features/tasks/SpaceTasksPage'));
const MyTasksPage = lazyPage(() => import('@/features/tasks/MyTasksPage'));
const CourseworkPage = lazyPage(() => import('@/features/coursework/CourseworkPage'));
const ConnectCourseworkPage = lazyPage(() => import('@/features/coursework/ConnectCourseworkPage'));
const CheckSchedulePage = lazyPage(() => import('@/features/coursework/CheckSchedulePage'));
const PollsPage = lazyPage(() => import('@/features/polls/PollsPage'));
const NewPollPage = lazyPage(() => import('@/features/polls/NewPollPage'));
const PollDetailPage = lazyPage(() => import('@/features/polls/PollDetailPage'));
const ResourcesPage = lazyPage(() => import('@/features/resources/ResourcesPage'));

const shell = (element: ReactNode) => (
  <RequireAuth><AppShell>{element}</AppShell></RequireAuth>
);

/** Everything that needs to know who you are. */
function AppRoutes() {
  return (
    <AuthProvider>
      <TourHost>
        <FetchAhead />
        <NotificationsProvider>
          <ToastProvider>
            <ConfirmProvider>
              <Suspense fallback={<Spinner />}>
                <Routes>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/onboarding" element={<RequireAuth><OnboardingPage /></RequireAuth>} />
                  <Route path="/invite/:username" element={<RequireAuth guests><InvitePage /></RequireAuth>} />
                  <Route path="/join/:code" element={<RequireAuth guests><JoinSpacePage /></RequireAuth>} />
                  <Route path="/" element={shell(<HomePage />)} />
                  <Route path="/schedule" element={shell(<SchedulePage />)} />
                  <Route path="/schedule/availability" element={shell(<AvailabilitySettingsPage />)} />
                  <Route path="/calendar" element={shell(<CalendarPage />)} />
                  <Route path="/tasks" element={shell(<MyTasksPage />)} />
                  <Route path="/coursework" element={shell(<CourseworkPage />)} />
                  <Route path="/coursework/connect" element={<RequireAuth><ConnectCourseworkPage /></RequireAuth>} />
                  <Route path="/schedule/omnivox" element={<RequireAuth><CheckSchedulePage /></RequireAuth>} />
                  <Route path="/upload" element={<RequireAuth><UploadPage /></RequireAuth>} />
                  <Route path="/friends" element={shell(<FriendsPage />)} />
                  <Route path="/spaces" element={shell(<SpacesPage />)} />
                  <Route path="/spaces/new" element={shell(<CreateSpacePage />)} />
                  <Route path="/spaces/:spaceId" element={shell(<SpaceLayout />)}>
                    <Route index element={<SpaceOverviewPage />} />
                    <Route path="availability" element={<FindTimePage />} />
                    <Route path="calendar" element={<SpaceCalendarPage />} />
                    <Route path="events/new" element={<EventFormPage />} />
                    <Route path="events/:eventId" element={<EventDetailPage />} />
                    <Route path="events/:eventId/edit" element={<EventFormPage />} />
                    <Route path="tasks" element={<SpaceTasksPage />} />
                    <Route path="polls" element={<PollsPage />} />
                    <Route path="polls/new" element={<NewPollPage />} />
                    <Route path="polls/:pollId" element={<PollDetailPage />} />
                    <Route path="resources" element={<ResourcesPage />} />
                    <Route path="members" element={<SpaceMembersPage />} />
                    <Route path="settings" element={<SpaceSettingsPage />} />
                  </Route>
                  <Route path="/notifications" element={shell(<NotificationsPage />)} />
                  <Route path="/settings" element={shell(<SettingsPage />)} />
                  <Route path="/settings/customization" element={shell(<CustomizationPage />)} />
                  <Route path="/settings/notifications" element={shell(<NotificationSettingsPage />)} />
                  {/* The tab was called Profile until the settings rename; old links,
                      bookmarks and home-screen shortcuts still point here. */}
                  <Route path="/profile" element={<Navigate to="/settings" replace />} />
                  <Route path="/u/:username" element={shell(<FriendSchedulePage />)} />
                  <Route path="/compare" element={shell(<ComparePage />)} />
                  <Route path="/compare/:username" element={shell(<ComparePage />)} />
                  <Route path="/plan" element={shell(<PlanPage />)} />
                  <Route path="/plans/new" element={shell(<PlanFormPage />)} />
                  <Route path="/plans/:eventId" element={shell(<PlanDetailPage />)} />
                  <Route path="/plans/:eventId/edit" element={shell(<PlanFormPage />)} />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </Suspense>
            </ConfirmProvider>
          </ToastProvider>
        </NotificationsProvider>
      </TourHost>
    </AuthProvider>
  );
}

/** Tells the colour theme which page this is. Here, so the pages without a navigation bar are told too. */
function PageColour() {
  const { pathname } = useLocation();
  useLayoutEffect(() => showColourPage(pathname), [pathname]);
  return null;
}

export default function App() {
  // The legal pages are deliberately outside AuthProvider: a privacy policy
  // or a set of terms has to be readable before you have an account, or it
  // isn't much use to anyone. /wifi — the poster landing page — sits in the
  // same bucket for the same reason, and reads no session state at all. So does
  // /icon, which an iPhone opens in a browser that has never signed in.
  // `/*` covers every other route.
  return (
    <SmoothRouter>
      <ScrollToTop />
      <PageColour />
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route path="/wifi" element={<WifiPage />} />
          <Route path="/icon/:id" element={<IconPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/*" element={<AppRoutes />} />
        </Routes>
      </Suspense>
    </SmoothRouter>
  );
}
