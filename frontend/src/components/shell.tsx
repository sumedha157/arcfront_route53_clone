'use client';

import AppLayout, { type AppLayoutProps } from '@cloudscape-design/components/app-layout';
import BreadcrumbGroup, { type BreadcrumbGroupProps } from '@cloudscape-design/components/breadcrumb-group';
import Flashbar from '@cloudscape-design/components/flashbar';
import SideNavigation, { type SideNavigationProps } from '@cloudscape-design/components/side-navigation';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';
import { useNotificationItems } from './notifications';

export const ROOT = '/route53/v2';

const NAV_ITEMS: SideNavigationProps.Item[] = [
  { type: 'link', text: 'Dashboard', href: `${ROOT}/home` },
  { type: 'link', text: 'Hosted zones', href: `${ROOT}/hostedzones` },
  { type: 'link', text: 'Health checks', href: `${ROOT}/healthchecks` },
  { type: 'link', text: 'Profiles', href: `${ROOT}/profiles` },
  {
    type: 'section',
    text: 'IP-based routing',
    items: [{ type: 'link', text: 'CIDR collections', href: `${ROOT}/cidrcollections` }],
  },
  {
    type: 'section',
    text: 'Traffic flow',
    items: [
      { type: 'link', text: 'Traffic policies', href: `${ROOT}/trafficpolicies` },
      { type: 'link', text: 'Policy records', href: `${ROOT}/policyrecords` },
    ],
  },
  {
    type: 'section',
    text: 'Domains',
    items: [
      { type: 'link', text: 'Registered domains', href: `${ROOT}/domains` },
      { type: 'link', text: 'Requests', href: `${ROOT}/domains/requests` },
    ],
  },
  {
    type: 'section',
    text: 'Resolver',
    items: [
      { type: 'link', text: 'VPCs', href: `${ROOT}/resolver/vpcs` },
      { type: 'link', text: 'Inbound endpoints', href: `${ROOT}/resolver/inbound-endpoints` },
      { type: 'link', text: 'Outbound endpoints', href: `${ROOT}/resolver/outbound-endpoints` },
      { type: 'link', text: 'Rules', href: `${ROOT}/resolver/rules` },
      { type: 'link', text: 'Query logging', href: `${ROOT}/resolver/query-logging` },
    ],
  },
  {
    type: 'section',
    text: 'DNS Firewall',
    items: [
      { type: 'link', text: 'Rule groups', href: `${ROOT}/firewall/rule-groups` },
      { type: 'link', text: 'Domain lists', href: `${ROOT}/firewall/domain-lists` },
    ],
  },
];

/** Every link in the nav, flattened, so the coming-soon page can show the right title. */
export const NAV_TITLES: Record<string, string> = Object.fromEntries(
  NAV_ITEMS.flatMap((i) => (i.type === 'section' ? i.items : [i]))
    .filter((i): i is SideNavigationProps.Link => i.type === 'link')
    .map((i) => [i.href, i.text]),
);

/** onFollow handler that routes internal links client-side instead of a full page load. */
export function useFollow() {
  const router = useRouter();
  return useCallback(
    (e: CustomEvent<{ href?: string; external?: boolean }>) => {
      if (e.detail.external || !e.detail.href) return;
      e.preventDefault();
      router.push(e.detail.href);
    },
    [router],
  );
}

interface ShellProps {
  breadcrumbs: BreadcrumbGroupProps.Item[];
  children: ReactNode;
  contentType?: AppLayoutProps.ContentType;
  splitPanel?: ReactNode;
  onSplitPanelClose?: () => void;
}

export function Shell({ breadcrumbs, children, contentType = 'default', splitPanel, onSplitPanelClose }: ShellProps) {
  const pathname = usePathname();
  const follow = useFollow();
  const notifications = useNotificationItems();
  const [navOpen, setNavOpen] = useState(true);
  const [splitPrefs, setSplitPrefs] = useState<AppLayoutProps.SplitPanelPreferences>({ position: 'side' });
  const activeHref = pathname.startsWith(`${ROOT}/hostedzones`) ? `${ROOT}/hostedzones` : pathname;

  return (
    <AppLayout
      headerSelector="#top-nav"
      contentType={contentType}
      navigationOpen={navOpen}
      onNavigationChange={(e) => setNavOpen(e.detail.open)}
      navigation={
        <SideNavigation header={{ href: `${ROOT}/home`, text: 'Route 53' }} activeHref={activeHref} items={NAV_ITEMS} onFollow={follow} />
      }
      breadcrumbs={
        <BreadcrumbGroup items={[{ text: 'Route 53', href: `${ROOT}/home` }, ...breadcrumbs]} onFollow={follow} ariaLabel="Breadcrumbs" />
      }
      notifications={<Flashbar items={notifications} />}
      toolsHide
      splitPanel={splitPanel}
      splitPanelOpen={Boolean(splitPanel)}
      onSplitPanelToggle={(e) => !e.detail.open && onSplitPanelClose?.()}
      splitPanelPreferences={splitPrefs}
      onSplitPanelPreferencesChange={(e) => setSplitPrefs(e.detail)}
      content={children}
    />
  );
}
