'use client';

import TopNavigation from '@cloudscape-design/components/top-navigation';
import { applyMode, Mode } from '@cloudscape-design/global-styles';
import { useEffect, type ReactNode } from 'react';
import { NotificationsProvider } from '@/components/notifications';
import { ROOT, useFollow } from '@/components/shell';
import { api, useApi } from '@/lib/api';

const THEME_KEY = 'route53-theme';

function setTheme(mode: string) {
  localStorage.setItem(THEME_KEY, mode);
  applyMode(mode === 'dark' ? Mode.Dark : Mode.Light);
}

async function signOut() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  // Full reload on purpose: drops every bit of client state from the signed-in session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign('/login');
}

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  const me = useApi<{ username: string }>('/auth/me');
  const follow = useFollow();

  useEffect(() => {
    applyMode(localStorage.getItem(THEME_KEY) === 'dark' ? Mode.Dark : Mode.Light);
  }, []);

  return (
    <NotificationsProvider>
      <div id="top-nav" className="top-nav">
        <TopNavigation
          identity={{ href: `${ROOT}/hostedzones`, title: 'Route 53 Console', onFollow: follow }}
          utilities={[
            { type: 'button', iconName: 'notification', ariaLabel: 'Notifications', title: 'Notifications' },
            {
              type: 'menu-dropdown',
              iconName: 'settings',
              ariaLabel: 'Settings',
              title: 'Settings',
              items: [
                { id: 'light', text: 'Light mode' },
                { id: 'dark', text: 'Dark mode' },
              ],
              onItemClick: (e) => setTheme(e.detail.id),
            },
            { type: 'button', text: 'Global', title: 'Route 53 is a global service' },
            {
              type: 'menu-dropdown',
              text: me.data?.username ?? '',
              description: 'Account ID: 1234-5678-9012',
              iconName: 'user-profile',
              items: [{ id: 'signout', text: 'Sign out' }],
              onItemClick: (e) => e.detail.id === 'signout' && signOut(),
            },
          ]}
          i18nStrings={{ overflowMenuTriggerText: 'More', overflowMenuTitleText: 'All' }}
        />
      </div>
      {children}
    </NotificationsProvider>
  );
}
