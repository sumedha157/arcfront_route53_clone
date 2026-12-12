'use client';

import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useNotify } from '@/components/notifications';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, errorMessage, useApi, type Zone } from '@/lib/api';

const PLACEHOLDER = `$ORIGIN example.com.
$TTL 3600
www     IN  A      192.0.2.10
mail    IN  MX     10 mx1
blog    IN  CNAME  www`;

export default function ImportZoneFilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const notify = useNotify();
  const zone = useApi<Zone>(`/hosted-zones/${id}`);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const detailsHref = `${ROOT}/hostedzones/${id}`;

  async function submit() {
    if (!text.trim()) return setError('Paste the contents of a zone file.');
    setBusy(true);
    setError('');
    try {
      const { created } = await api<{ created: number }>(`/hosted-zones/${id}/import`, { method: 'POST', body: { zone_file: text } });
      notify({ type: 'success', content: `Successfully imported ${created} record${created === 1 ? '' : 's'}.` });
      router.push(detailsHref);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Shell
      breadcrumbs={[
        { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
        { text: zone.data ? displayName(zone.data.name) : id, href: detailsHref },
        { text: 'Import zone file', href: `${detailsHref}/import` },
      ]}
      contentType="form"
    >
      <ContentLayout
        header={
          <Header variant="h1" description="Create records in this hosted zone from a BIND-format zone file.">
            Import zone file
          </Header>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Form
            errorText={error}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button formAction="none" variant="link" onClick={() => router.push(detailsHref)}>
                  Cancel
                </Button>
                <Button variant="primary" loading={busy}>
                  Import
                </Button>
              </SpaceBetween>
            }
          >
            <Container header={<Header variant="h2">Zone file</Header>}>
              <FormField
                label="Zone file"
                description="Paste the zone file contents. The SOA record and the NS records for the zone apex are ignored, because Route 53 creates its own. If any record is invalid or already exists, nothing is imported."
                stretch
              >
                <Textarea value={text} rows={16} placeholder={PLACEHOLDER} spellcheck={false} onChange={(e) => setText(e.detail.value)} />
              </FormField>
            </Container>
          </Form>
        </form>
      </ContentLayout>
    </Shell>
  );
}
