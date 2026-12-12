'use client';

import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Spinner from '@cloudscape-design/components/spinner';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useNotify } from '@/components/notifications';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, errorMessage, useApi, type Zone } from '@/lib/api';

/** Only the description can change after creation, as in Route 53. */
function EditZoneForm({ zone }: { zone: Zone }) {
  const router = useRouter();
  const notify = useNotify();
  const [comment, setComment] = useState(zone.comment);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const detailsHref = `${ROOT}/hostedzones/${zone.id}`;

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const updated = await api<Zone>(`/hosted-zones/${zone.id}`, { method: 'PATCH', body: { comment } });
      notify({ type: 'success', content: `${displayName(updated.name)} was successfully updated.` });
      router.push(detailsHref);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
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
              Save changes
            </Button>
          </SpaceBetween>
        }
      >
        <Container header={<Header variant="h2">Hosted zone configuration</Header>}>
          <SpaceBetween size="l">
            <FormField label="Domain name" description="You can't change the domain name of an existing hosted zone.">
              <Input value={displayName(zone.name)} disabled />
            </FormField>
            <FormField
              label={
                <>
                  Description - <i>optional</i>
                </>
              }
              description="This value lets you distinguish hosted zones that have the same name."
              constraintText={`The description can have up to 256 characters. ${comment.length}/256`}
            >
              <Input value={comment} onChange={(e) => setComment(e.detail.value.slice(0, 256))} />
            </FormField>
            <FormField label="Type">
              <Input value={zone.type === 'public' ? 'Public hosted zone' : 'Private hosted zone'} disabled />
            </FormField>
          </SpaceBetween>
        </Container>
      </Form>
    </form>
  );
}

export default function EditHostedZonePage() {
  const { id } = useParams<{ id: string }>();
  const zone = useApi<Zone>(`/hosted-zones/${id}`);
  const name = zone.data ? displayName(zone.data.name) : id;

  return (
    <Shell
      breadcrumbs={[
        { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
        { text: name, href: `${ROOT}/hostedzones/${id}` },
        { text: 'Edit hosted zone', href: `${ROOT}/hostedzones/${id}/edit` },
      ]}
      contentType="form"
    >
      <ContentLayout header={<Header variant="h1">Edit hosted zone</Header>}>
        {zone.data ? <EditZoneForm zone={zone.data} /> : zone.error ? zone.error.message : <Spinner size="large" />}
      </ContentLayout>
    </Shell>
  );
}
