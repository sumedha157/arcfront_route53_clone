'use client';

import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import CollectionPreferences, { type CollectionPreferencesProps } from '@cloudscape-design/components/collection-preferences';
import ContentLayout from '@cloudscape-design/components/content-layout';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Pagination from '@cloudscape-design/components/pagination';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import SplitPanel from '@cloudscape-design/components/split-panel';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';
import TextFilter, { type TextFilterProps } from '@cloudscape-design/components/text-filter';
import { useParams, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { DeleteZoneModal } from '@/components/delete-zone-modal';
import { useNotify } from '@/components/notifications';
import { RECORD_TYPES } from '@/components/record-form';
import { ROOT, Shell } from '@/components/shell';
import { api, displayName, useApi, useDebounced, type DnsRecord, type Page, type Zone } from '@/lib/api';
import { useShortcuts } from '@/lib/use-shortcuts';

const Values = ({ values }: { values: string[] }) => (
  <>
    {values.map((v) => (
      <div key={v}>{v}</div>
    ))}
  </>
);

const COLUMNS: TableProps.ColumnDefinition<DnsRecord>[] = [
  { id: 'name', header: 'Record name', cell: (r) => displayName(r.name), isRowHeader: true },
  { id: 'type', header: 'Type', cell: (r) => r.type },
  { id: 'routing', header: 'Routing policy', cell: () => 'Simple' },
  { id: 'differentiator', header: 'Differentiator', cell: () => '-' },
  { id: 'alias', header: 'Alias', cell: () => 'No' },
  { id: 'value', header: 'Value/Route traffic to', cell: (r) => <Values values={r.values} /> },
  { id: 'ttl', header: 'TTL (seconds)', cell: (r) => r.ttl },
  { id: 'healthCheck', header: 'Health check ID', cell: () => '-' },
  { id: 'evaluateHealth', header: 'Evaluate target health', cell: () => '-' },
];

const DEFAULT_PREFS: CollectionPreferencesProps.Preferences = {
  pageSize: 50,
  contentDisplay: COLUMNS.map((c) => ({ id: c.id!, visible: true })),
};

const TYPE_FILTER_OPTIONS = [{ value: '', label: 'All types' }, ...RECORD_TYPES.map((t) => ({ value: t.type, label: t.type })), { value: 'SOA', label: 'SOA' }];

const isDefaultRecord = (r: DnsRecord, zone: Zone) => r.type === 'SOA' || (r.type === 'NS' && r.name === zone.name);

const SPLIT_PANEL_I18N = {
  preferencesTitle: 'Split panel preferences',
  preferencesPositionLabel: 'Split panel position',
  preferencesPositionDescription: 'Choose the default split panel position for the service.',
  preferencesPositionSide: 'Side',
  preferencesPositionBottom: 'Bottom',
  preferencesConfirm: 'Confirm',
  preferencesCancel: 'Cancel',
  closeButtonAriaLabel: 'Close panel',
  openButtonAriaLabel: 'Open panel',
  resizeHandleAriaLabel: 'Resize split panel',
};

export default function HostedZoneDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const notify = useNotify();
  const zoneReq = useApi<Zone>(`/hosted-zones/${id}`);
  const zone = zoneReq.data;

  const [filterText, setFilterText] = useState('');
  const search = useDebounced(filterText);
  const [typeFilter, setTypeFilter] = useState(TYPE_FILTER_OPTIONS[0]);
  const [page, setPage] = useState(1);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [selected, setSelected] = useState<DnsRecord[]>([]);
  const [modal, setModal] = useState<'zone' | 'records' | null>(null);
  const [deletingRecords, setDeletingRecords] = useState(false);
  const filterRef = useRef<TextFilterProps.Ref>(null);
  useShortcuts({ '/': () => filterRef.current?.focus(), c: () => router.push(`${ROOT}/hostedzones/${id}/records/create`) });

  const pageSize = prefs.pageSize ?? 50;
  const qs = new URLSearchParams({ search, page: String(page), page_size: String(pageSize) });
  if (typeFilter.value) qs.set('type', typeFilter.value);
  const records = useApi<Page<DnsRecord>>(`/hosted-zones/${id}/records?${qs}`);
  const total = records.data?.total ?? 0;

  const breadcrumbs = [
    { text: 'Hosted zones', href: `${ROOT}/hostedzones` },
    { text: zone ? displayName(zone.name) : id, href: `${ROOT}/hostedzones/${id}` },
  ];

  if (zoneReq.error) {
    return (
      <Shell breadcrumbs={breadcrumbs}>
        <Alert type="error" header="Hosted zone not found" action={<Button onClick={() => router.push(`${ROOT}/hostedzones`)}>Back to hosted zones</Button>}>
          {zoneReq.error.message}
        </Alert>
      </Shell>
    );
  }

  async function deleteRecords() {
    setDeletingRecords(true);
    const results = await Promise.allSettled(
      selected.map((r) => api(`/hosted-zones/${id}/records/${r.id}`, { method: 'DELETE' })),
    );
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const failed = results.length - ok;
    if (ok) notify({ type: 'success', content: `Successfully deleted ${ok} record${ok === 1 ? '' : 's'}.` });
    if (failed) notify({ type: 'error', content: `Failed to delete ${failed} record${failed === 1 ? '' : 's'}.` });
    setDeletingRecords(false);
    setModal(null);
    setSelected([]);
    records.reload();
    zoneReq.reload();
  }

  const selectedHasDefault = zone ? selected.some((r) => isDefaultRecord(r, zone)) : false;
  const single = selected.length === 1 ? selected[0] : undefined;

  const splitPanel = single && (
    <SplitPanel
      header="Record details"
      headerActions={<Button onClick={() => router.push(`${ROOT}/hostedzones/${id}/records/${single.id}/edit`)}>Edit record</Button>}
      i18nStrings={SPLIT_PANEL_I18N}
    >
      <KeyValuePairs
        columns={1}
        items={[
          { label: 'Record name', value: displayName(single.name) },
          { label: 'Record type', value: single.type },
          { label: 'Value', value: <Values values={single.values} /> },
          { label: 'Alias', value: 'No' },
          { label: 'TTL (seconds)', value: single.ttl },
          { label: 'Routing policy', value: 'Simple' },
        ]}
      />
    </SplitPanel>
  );

  const recordsTable = (
    <Table
      trackBy="id"
      items={records.data?.items ?? []}
      loading={records.loading && !records.data}
      loadingText="Loading records"
      columnDefinitions={COLUMNS}
      columnDisplay={prefs.contentDisplay}
      selectionType="multi"
      selectedItems={selected}
      onSelectionChange={(e) => setSelected(e.detail.selectedItems)}
      ariaLabels={{
        selectionGroupLabel: 'Record selection',
        itemSelectionLabel: (_, r) => `${displayName(r.name)} ${r.type}`,
        allItemsSelectionLabel: () => 'Select all records',
      }}
      header={
        <Header
          counter={records.data ? `(${total})` : undefined}
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={!selected.length || selectedHasDefault}
                disabledReason={selectedHasDefault ? "The NS and SOA records at the zone apex can't be deleted." : undefined}
                onClick={() => setModal('records')}
              >
                Delete record
              </Button>
              <Button onClick={() => router.push(`${ROOT}/hostedzones/${id}/import`)}>Import zone file</Button>
              <Button variant="primary" onClick={() => router.push(`${ROOT}/hostedzones/${id}/records/create`)}>
                Create record
              </Button>
            </SpaceBetween>
          }
        >
          Records
        </Header>
      }
      filter={
        <div className="table-filters">
          <div className="table-filters__search">
            <TextFilter
              ref={filterRef}
              filteringText={filterText}
              filteringPlaceholder="Filter records by property or value"
              filteringAriaLabel="Filter records"
              countText={search ? `${total} ${total === 1 ? 'match' : 'matches'}` : undefined}
              onChange={(e) => {
                setFilterText(e.detail.filteringText);
                setPage(1);
              }}
            />
          </div>
          <div className="table-filters__select">
            <Select
              ariaLabel="Filter by type"
              selectedOption={typeFilter}
              options={TYPE_FILTER_OPTIONS}
              onChange={(e) => {
                setTypeFilter(e.detail.selectedOption as typeof typeFilter);
                setPage(1);
              }}
            />
          </div>
        </div>
      }
      pagination={
        <Pagination currentPageIndex={page} pagesCount={Math.max(1, Math.ceil(total / pageSize))} onChange={(e) => setPage(e.detail.currentPageIndex)} />
      }
      preferences={
        <CollectionPreferences
          title="Preferences"
          confirmLabel="Confirm"
          cancelLabel="Cancel"
          preferences={prefs}
          onConfirm={(e) => {
            setPrefs(e.detail);
            setPage(1);
          }}
          pageSizePreference={{ title: 'Page size', options: [10, 50, 100, 300].map((n) => ({ value: n, label: `${n} records` })) }}
          contentDisplayPreference={{
            title: 'Select visible columns',
            options: COLUMNS.map((c) => ({ id: c.id!, label: String(c.header), alwaysVisible: c.id === 'name' })),
          }}
        />
      }
      empty={
        <Box textAlign="center" color="inherit" padding="l">
          <b>No records</b>
          <Box variant="p" color="inherit">
            No records match the filter.
          </Box>
        </Box>
      }
    />
  );

  return (
    <Shell breadcrumbs={breadcrumbs} contentType="table" splitPanel={splitPanel} onSplitPanelClose={() => setSelected([])}>
      <ContentLayout
        header={
          <Header
            variant="h1"
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <ButtonDropdown
                  disabled={!zone}
                  items={[
                    { id: 'bind', text: 'BIND zone file', href: `/api/hosted-zones/${id}/export?format=bind`, download: true },
                    { id: 'json', text: 'JSON', href: `/api/hosted-zones/${id}/export?format=json`, download: true },
                  ]}
                >
                  Export zone file
                </ButtonDropdown>
                <Button disabled={!zone} onClick={() => setModal('zone')}>
                  Delete zone
                </Button>
              </SpaceBetween>
            }
          >
            {zone ? displayName(zone.name) : ''}
          </Header>
        }
      >
        {zone && (
          <SpaceBetween size="l">
            <ExpandableSection
              variant="container"
              headerText="Hosted zone details"
              headerActions={<Button onClick={() => router.push(`${ROOT}/hostedzones/${id}/edit`)}>Edit hosted zone</Button>}
            >
              <KeyValuePairs
                columns={3}
                items={[
                  { label: 'Hosted zone name', value: displayName(zone.name) },
                  { label: 'Hosted zone ID', value: zone.id },
                  { label: 'Description', value: zone.comment || '-' },
                  { label: 'Type', value: zone.type === 'public' ? 'Public hosted zone' : 'Private hosted zone' },
                  { label: 'Record count', value: zone.record_count },
                  { label: 'Query log', value: '-' },
                  { label: 'Name servers', value: <Values values={zone.name_servers ?? []} /> },
                  ...(zone.vpc_id ? [{ label: 'VPC', value: `${zone.vpc_id} (${zone.vpc_region})` }] : []),
                ]}
              />
            </ExpandableSection>
            <Tabs
              tabs={[
                { id: 'records', label: `Records (${zone.record_count})`, content: recordsTable },
                {
                  id: 'dnssec',
                  label: 'DNSSEC signing',
                  content: (
                    <Box textAlign="center" padding="xxl" color="text-body-secondary">
                      DNSSEC signing is coming soon.
                    </Box>
                  ),
                },
                {
                  id: 'tags',
                  label: 'Hosted zone tags (0)',
                  content: (
                    <Box textAlign="center" padding="xxl" color="text-body-secondary">
                      No tags associated with the resource.
                    </Box>
                  ),
                },
              ]}
            />
          </SpaceBetween>
        )}
      </ContentLayout>

      {modal === 'zone' && zone && (
        <DeleteZoneModal zone={zone} onClose={() => setModal(null)} onDeleted={() => router.push(`${ROOT}/hostedzones`)} />
      )}
      <Modal
        visible={modal === 'records'}
        onDismiss={() => setModal(null)}
        header={`Delete record${selected.length === 1 ? '' : 's'}`}
        footer={
          <Box float="right">
            <SpaceBetween direction="horizontal" size="xs">
              <Button variant="link" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button variant="primary" loading={deletingRecords} onClick={deleteRecords}>
                Delete
              </Button>
            </SpaceBetween>
          </Box>
        }
      >
        <SpaceBetween size="s">
          <Box>Permanently delete the following records? You can&apos;t undo this action.</Box>
          <ul>
            {selected.map((r) => (
              <li key={r.id}>
                {displayName(r.name)} ({r.type})
              </li>
            ))}
          </ul>
        </SpaceBetween>
      </Modal>
    </Shell>
  );
}
