import { NavLink } from 'react-router-dom';
import { UTILITY_LINKS, type UtilityLink } from '@/domain/navTabs';
import { useAuth } from '@/features/auth/AuthProvider';
import { useNotifications } from '@/features/notifications/NotificationsProvider';
import Avatar from './Avatar';
import Icon from './Icon';

/**
 * Friends, Notifications and Settings as round buttons — the phone top bar
 * shows all three, the desktop header the last two (Friends is a full tab
 * there). Settings is the student's own avatar. Each carries a real label for
 * screen readers and a tooltip, since an icon alone is a guess.
 */
export default function UtilityLinks({ links = UTILITY_LINKS }: { links?: readonly UtilityLink[] }) {
  const { profile } = useAuth();
  const { unread } = useNotifications();

  return (
    <ul className="flex items-center gap-2">
      {links.map((link) => {
        const badge = link.to === '/notifications' && unread > 0;
        const label = badge ? `${link.label}, ${unread} unread` : link.label;
        const me = link.to === '/settings' && profile;
        return (
          <li key={link.to}>
            <NavLink
              to={link.to}
              aria-label={label}
              title={link.label}
              className={({ isActive }) =>
                `relative flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-ink text-night' : 'bg-surface text-ink active:bg-raised'
                }`
              }
            >
              {me ? <Avatar username={me.username} /> : <Icon name={link.icon} className="h-5 w-5" />}
              {badge && (
                <span
                  aria-hidden
                  className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-coral px-1 text-[11px] font-semibold leading-none text-night ring-2 ring-ground"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </NavLink>
          </li>
        );
      })}
    </ul>
  );
}
