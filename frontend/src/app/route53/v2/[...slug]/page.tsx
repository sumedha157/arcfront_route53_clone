'use client';

import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { usePathname } from 'next/navigation';
import { NAV_TITLES, ROOT, Shell, useFollow } from '@/components/shell';

/** Placeholder for every console section that is not part of this clone. */
export default function ComingSoonPage() {
  const pathname = usePathname();
  const follow = useFollow();
  const title = NAV_TITLES[pathname] ?? 'Page not available';

  return (
    <Shell breadcrumbs={[{ text: title, href: pathname }]}>
      <ContentLayout header={<Header variant="h1">{title}</Header>}>
        <Container>
          <Box textAlign="center" padding={{ vertical: 'xxxl' }}>
            <SpaceBetween size="m">
              <Box variant="h2" tagOverride="p">
                Coming soon
              </Box>
              <Box color="text-body-secondary">This section is not part of the clone yet.</Box>
              <Button href={`${ROOT}/hostedzones`} onFollow={follow}>
                Go to hosted zones
              </Button>
            </SpaceBetween>
          </Box>
        </Container>
      </ContentLayout>
    </Shell>
  );
}
