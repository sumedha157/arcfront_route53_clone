'use client';

import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Spinner from '@cloudscape-design/components/spinner';
import { useParams, useRouter } from 'next/navigation';
import { useNotify } from '@/components/notifications';
import { RecordForm, type RecordFormValues } from '@/components/record-form';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, useApi, type DnsRecord, type Zone } from '@/lib/api';

export default function EditRecordPage() {
  const { id, rid } = useParams<{ id: string; rid: string }>();
  const router = useRouter();
  const notify = useNotify();
  const zone = useApi<Zone>(`/hosted-zones/${id}`);
  const record = useApi<DnsRecord>(`/hosted-zones/${id}/records/${rid}`);
  const detailsHref = `${ROOT}/hostedzones/${id}`;
  const error = zone.error ?? record.error;

  async function save({ ttl, values }: RecordFormValues) {
    const rec = await api<DnsRecord>(`/hosted-zones/${id}/records/${rid}`, { method: 'PATCH', body: { ttl, values } });
    notify({ type: 'success', content: `Record ${displayName(rec.name)} was successfully updated.` });
    router.push(detailsHref);
  }

  return (
    <Shell
      breadcrumbs={[
        { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
        { text: zone.data ? displayName(zone.data.name) : id, href: detailsHref },
        { text: 'Edit record', href: `${detailsHref}/records/${rid}/edit` },
      ]}
      contentType="form"
    >
      <ContentLayout header={<Header variant="h1">Edit record</Header>}>
        {zone.data && record.data ? (
          <RecordForm zoneName={zone.data.name} record={record.data} onSubmit={save} onCancel={() => router.push(detailsHref)} />
        ) : error ? (
          error.message
        ) : (
          <Spinner size="large" />
        )}
      </ContentLayout>
    </Shell>
  );
}
