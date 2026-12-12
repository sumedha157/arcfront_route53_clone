'use client';

import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Spinner from '@cloudscape-design/components/spinner';
import { useParams, useRouter } from 'next/navigation';
import { useNotify } from '@/components/notifications';
import { RecordForm, type RecordFormValues } from '@/components/record-form';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, useApi, type DnsRecord, type Zone } from '@/lib/api';

export default function CreateRecordPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const notify = useNotify();
  const zone = useApi<Zone>(`/hosted-zones/${id}`);
  const detailsHref = `${ROOT}/hostedzones/${id}`;

  async function create(values: RecordFormValues) {
    const rec = await api<DnsRecord>(`/hosted-zones/${id}/records`, { method: 'POST', body: values });
    notify({ type: 'success', content: `Record ${displayName(rec.name)} was successfully created.` });
    router.push(detailsHref);
  }

  return (
    <Shell
      breadcrumbs={[
        { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
        { text: zone.data ? displayName(zone.data.name) : id, href: detailsHref },
        { text: 'Create record', href: `${detailsHref}/records/create` },
      ]}
      contentType="form"
    >
      <ContentLayout header={<Header variant="h1">Create record</Header>}>
        {zone.data ? (
          <RecordForm zoneName={zone.data.name} onSubmit={create} onCancel={() => router.push(detailsHref)} />
        ) : zone.error ? (
          zone.error.message
        ) : (
          <Spinner size="large" />
        )}
      </ContentLayout>
    </Shell>
  );
}
